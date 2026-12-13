import type {
	IDataObject,
	IExecuteFunctions,
	IHookFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

type BeepoContext = IExecuteFunctions | IHookFunctions | ILoadOptionsFunctions;

export async function beepoApiRequest(
	this: BeepoContext,
	method: IHttpRequestMethods,
	path: string,
	body?: IDataObject,
	qs?: IDataObject,
	headers?: Record<string, string>,
): Promise<IDataObject> {
	const credentials = await this.getCredentials('beepoApi');
	const baseUrl = String(credentials.baseUrl || 'https://api.beepo.dev').replace(/\/+$/, '');
	const options: IHttpRequestOptions = {
		method,
		url: `${baseUrl}${path}`,
		json: true,
		headers: { 'User-Agent': 'n8n-nodes-beepo', ...headers },
	};
	if (body !== undefined) options.body = body;
	if (qs !== undefined) options.qs = qs;
	try {
		return (await this.helpers.httpRequestWithAuthentication.call(
			this,
			'beepoApi',
			options,
		)) as IDataObject;
	} catch (error) {
		throw new NodeApiError(this.getNode(), error as JsonObject);
	}
}

/** Turns "42", "4.5" and "true" into numbers and booleans, so counters can add them up. */
export function coerceValue(value: string): string | number | boolean {
	const v = value.trim();
	if (v === 'true') return true;
	if (v === 'false') return false;
	if (v !== '' && /^-?\d+(\.\d+)?$/.test(v) && Number.isFinite(Number(v))) return Number(v);
	return value;
}

export function parseJsonParameter(value: unknown, field: string): IDataObject {
	if (value === undefined || value === null || value === '') return {};
	if (typeof value === 'object') return value as IDataObject;
	try {
		const parsed = JSON.parse(String(value)) as unknown;
		if (parsed && typeof parsed === 'object' && !Array.isArray(parsed))
			return parsed as IDataObject;
	} catch {
		// fall through
	}
	throw new Error(`${field} must be a JSON object, like {"amount": 42}`);
}
