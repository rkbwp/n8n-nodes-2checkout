import type {
	IDataObject,
	IHookFunctions,
	INodeType,
	INodeTypeDescription,
	IWebhookFunctions,
	IWebhookResponseData,
} from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';

import {
	buildReadReceipt,
	ipnPairsToObject,
	parseFormBody,
	verifyIpnSignature,
	type IpnPairs,
} from '../TwoCheckout/IpnFunctions';

/** Falls back to n8n's parsed body if the raw body is not available. Keeps field order. */
function bodyDataToPairs(body: IDataObject): IpnPairs {
	const pairs: IpnPairs = [];
	for (const [name, value] of Object.entries(body)) {
		if (Array.isArray(value)) {
			for (const element of value) pairs.push([name, String(element ?? '')]);
		} else {
			pairs.push([name, value === undefined || value === null ? '' : String(value)]);
		}
	}
	return pairs;
}

export class TwoCheckoutTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: '2Checkout Trigger',
		name: 'twoCheckoutTrigger',
		icon: { light: 'file:../TwoCheckout/twoCheckout.svg', dark: 'file:../TwoCheckout/twoCheckout.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '=IPN',
		description: 'Starts the workflow when 2Checkout sends an IPN (Instant Payment Notification)',
		defaults: {
			name: '2Checkout Trigger',
		},
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'twoCheckoutApi',
				required: true,
			},
		],
		webhooks: [
			{
				// 2Checkout checks the IPN URL with a GET and expects 200.
				name: 'setup',
				httpMethod: 'GET',
				responseMode: 'onReceived',
				path: 'webhook',
			},
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: 'webhook',
			},
		],
		properties: [
			{
				displayName:
					'Copy the Production URL above into the 2Checkout Merchant Control Panel under Dashboard → Integrations → Webhooks & API → IPN Settings. 2Checkout has no API to register it.',
				name: 'notice',
				type: 'notice',
				default: '',
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				options: [
					{
						displayName: 'Order Statuses',
						name: 'orderStatuses',
						type: 'string',
						default: '',
						placeholder: 'e.g. COMPLETE, REFUND',
						description:
							'Comma-separated ORDERSTATUS values that start the workflow. Leave empty to start on every IPN. Other IPNs still get a read receipt so 2Checkout does not retry them.',
					},
				],
			},
		],
	};

	// 2Checkout has no API to register an IPN URL; the merchant pastes it in the control panel.
	// These methods satisfy n8n's webhook lifecycle without calling any API.
	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				return true;
			},
			async create(this: IHookFunctions): Promise<boolean> {
				return true;
			},
			async delete(this: IHookFunctions): Promise<boolean> {
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const res = this.getResponseObject();

		if (this.getWebhookName() === 'setup') {
			res.status(200).send('OK');
			return { noWebhookResponse: true };
		}

		const credentials = await this.getCredentials('twoCheckoutApi');
		const secretKey = credentials.secretKey as string;

		// The signature depends on field order and exact values, so prefer the raw body.
		const rawBody = this.getRequestObject().rawBody;
		const pairs = rawBody?.length
			? parseFormBody(rawBody.toString('utf8'))
			: bodyDataToPairs(this.getBodyData());

		if (!verifyIpnSignature(pairs, secretKey)) {
			res.status(400).send('<EPAYMENT>Error. Cannot verify signature.</EPAYMENT>');
			return { noWebhookResponse: true };
		}

		// Read receipt: tells 2Checkout the IPN was delivered, so it stops retrying.
		res
			.status(200)
			.type('text/html')
			.send(`${buildReadReceipt(pairs, secretKey, new Date())}\n`);

		const ipn = ipnPairsToObject(pairs);

		const options = this.getNodeParameter('options', {}) as IDataObject;
		const statusFilter = String(options.orderStatuses ?? '')
			.split(',')
			.map((status) => status.trim().toUpperCase())
			.filter((status) => status !== '');
		if (statusFilter.length > 0 && !statusFilter.includes(String(ipn.ORDERSTATUS ?? ''))) {
			return { noWebhookResponse: true };
		}

		return {
			noWebhookResponse: true,
			workflowData: [this.helpers.returnJsonArray([ipn as IDataObject])],
		};
	}
}
