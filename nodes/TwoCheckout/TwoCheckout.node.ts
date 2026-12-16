import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import { twoCheckoutApiRequest, twoCheckoutApiRequestAllItems } from './GenericFunctions';
import { orderFields, orderOperations } from './OrderDescription';

/** 2Checkout wants dates as Y-m-d; n8n dateTime fields give ISO strings. */
function toApiDate(value: unknown): string {
	return String(value).slice(0, 10);
}

export class TwoCheckout implements INodeType {
	description: INodeTypeDescription = {
		displayName: '2Checkout',
		name: 'twoCheckout',
		icon: { light: 'file:twoCheckout.svg', dark: 'file:twoCheckout.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Read orders from the 2Checkout (Verifone) REST API',
		defaults: {
			name: '2Checkout',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'twoCheckoutApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [{ name: 'Order', value: 'order' }],
				default: 'order',
			},
			...orderOperations,
			...orderFields,
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;
				let results: IDataObject[];

				if (resource === 'order' && operation === 'get') {
					const orderReference = (this.getNodeParameter('orderReference', i) as string).trim();
					if (!orderReference) {
						throw new NodeOperationError(this.getNode(), 'Order Reference is empty', {
							itemIndex: i,
						});
					}
					const order = await twoCheckoutApiRequest.call(
						this,
						'GET',
						`/orders/${encodeURIComponent(orderReference)}/`,
						{},
						undefined,
						i,
					);
					results = [order as IDataObject];
				} else if (resource === 'order' && operation === 'getAll') {
					const returnAll = this.getNodeParameter('returnAll', i) as boolean;
					const filters = this.getNodeParameter('filters', i, {}) as IDataObject;

					const qs: IDataObject = { ...filters };
					if (filters.StartDate) qs.StartDate = toApiDate(filters.StartDate);
					if (filters.EndDate) qs.EndDate = toApiDate(filters.EndDate);

					const limit = returnAll ? undefined : (this.getNodeParameter('limit', i) as number);
					results = await twoCheckoutApiRequestAllItems.call(this, '/orders/', qs, limit, i);
				} else {
					throw new NodeOperationError(
						this.getNode(),
						`The operation "${operation}" is not supported for resource "${resource}"`,
						{ itemIndex: i },
					);
				}

				returnData.push(
					...this.helpers.constructExecutionMetaData(this.helpers.returnJsonArray(results), {
						itemData: { item: i },
					}),
				);
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
					continue;
				}
				// Both constructors return the same error unchanged if it already is one of theirs.
				if (error instanceof NodeApiError) {
					throw new NodeApiError(this.getNode(), error as unknown as JsonObject, { itemIndex: i });
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
			}
		}

		return [returnData];
	}
}
