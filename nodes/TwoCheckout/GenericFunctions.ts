import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

export const BASE_URL = 'https://api.2checkout.com/rest/6.0';

/** Largest page size we ask for when "Return All" is on (the docs' maximum for paged order lists). */
export const MAX_PAGE_SIZE = 200;

/**
 * One call to the 2Checkout REST API. The credential's `authenticate` adds the signed
 * X-Avangate-Authentication header, so nothing auth-related happens here.
 */
export async function twoCheckoutApiRequest(
	this: IExecuteFunctions,
	method: IHttpRequestMethods,
	endpoint: string,
	qs: IDataObject = {},
	body?: IDataObject,
	itemIndex = 0,
): Promise<unknown> {
	const options: IHttpRequestOptions = {
		method,
		url: `${BASE_URL}${endpoint}`,
		qs,
		headers: { Accept: 'application/json' },
		json: true,
	};
	if (body !== undefined) options.body = body;

	try {
		return await this.helpers.httpRequestWithAuthentication.call(this, 'twoCheckoutApi', options);
	} catch (error) {
		throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex });
	}
}

/**
 * Search endpoints answer with { Items: [...], Pagination: { Page, Limit, Count } }.
 * Accept a plain array too, in case an endpoint returns one.
 */
export function extractItems(response: unknown): IDataObject[] {
	if (Array.isArray(response)) return response as IDataObject[];
	const items = (response as IDataObject | undefined)?.Items;
	return Array.isArray(items) ? (items as IDataObject[]) : [];
}

/**
 * Fetches items page by page. Stops when `limit` items are collected (if given),
 * when a page comes back short, or when the reported total Count is reached.
 */
export async function twoCheckoutApiRequestAllItems(
	this: IExecuteFunctions,
	endpoint: string,
	qs: IDataObject = {},
	limit?: number,
	itemIndex = 0,
): Promise<IDataObject[]> {
	const results: IDataObject[] = [];
	const pageSize = limit === undefined ? MAX_PAGE_SIZE : Math.min(limit, MAX_PAGE_SIZE);
	let page = 1;

	while (true) {
		const response = await twoCheckoutApiRequest.call(
			this,
			'GET',
			endpoint,
			{ ...qs, Page: page, Limit: pageSize },
			undefined,
			itemIndex,
		);
		const items = extractItems(response);
		results.push(...items);

		const total = ((response as IDataObject)?.Pagination as IDataObject | undefined)?.Count;
		const reachedLimit = limit !== undefined && results.length >= limit;
		const lastPage =
			items.length < pageSize || (typeof total === 'number' && results.length >= total);
		if (reachedLimit || lastPage) break;
		page++;
	}

	return limit === undefined ? results : results.slice(0, limit);
}
