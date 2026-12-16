import type {
	IAuthenticate,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

import { AUTH_HEADER_NAME, buildAuthHeader } from './twoCheckoutAuth';

export class TwoCheckoutApi implements ICredentialType {
	name = 'twoCheckoutApi';

	displayName = '2Checkout API';

	icon = 'file:twoCheckout.svg' as const;

	documentationUrl =
		'https://docs.2checkout.com/api-reference/reference/authentication.md';

	properties: INodeProperties[] = [
		{
			displayName: 'Merchant Code',
			name: 'merchantCode',
			type: 'string',
			default: '',
			required: true,
			description:
				'Your 2Checkout merchant code. Find it in the Merchant Control Panel under Integrations → Webhooks & API.',
		},
		{
			displayName: 'Secret Key',
			name: 'secretKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description:
				'Your 2Checkout secret key, from the same Webhooks & API page. Used to sign every request.',
		},
	];

	// The header contains an HMAC of the current time, so it must be computed per request.
	authenticate: IAuthenticate = async (credentials, requestOptions) => {
		const header = buildAuthHeader(
			credentials.merchantCode as string,
			credentials.secretKey as string,
			new Date(),
		);

		return {
			...requestOptions,
			headers: {
				...requestOptions.headers,
				[AUTH_HEADER_NAME]: header,
				Accept: 'application/json',
			},
		};
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://api.2checkout.com/rest/6.0',
			url: '/leads/',
			method: 'GET',
		},
	};
}
