import { createHmac, timingSafeEqual } from 'crypto';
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
		// A repeat of an Idempotency-Key is not a failure: Beepo answers 409 with the first event's id.
		const duplicate = duplicateOf(error);
		if (duplicate) return duplicate;
		throw new NodeApiError(this.getNode(), error as JsonObject);
	}
}

/** The body of a 409 "duplicate idempotency key" answer, or undefined for any other error. */
export function duplicateOf(error: unknown): IDataObject | undefined {
	type Failure = {
		httpCode?: string;
		status?: number;
		response?: { status?: number; data?: unknown; body?: unknown };
		cause?: Failure;
	};
	// httpRequestWithAuthentication wraps the HTTP error in a NodeApiError: the response is on its cause.
	const e = error as Failure;
	const response = e?.response ?? e?.cause?.response;
	const status = Number(response?.status ?? e?.httpCode ?? e?.status);
	let data = response?.data ?? response?.body;
	if (typeof data === 'string') {
		try {
			data = JSON.parse(data) as unknown;
		} catch {
			return undefined;
		}
	}
	if (status !== 409 || !data || typeof data !== 'object') return undefined;
	const body = data as IDataObject;
	return body.duplicate === true ? { ...body, duplicate: true } : undefined;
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

/** Max age of a signed delivery, like the SDK's verifySignature. */
const TOLERANCE_SECONDS = 300;

export function verifyBeepoSignature(
	rawBody: string,
	header: string | undefined,
	secret: string,
	now = Math.floor(Date.now() / 1000),
): boolean {
	if (!header) return false;
	const parts: Record<string, string> = {};
	for (const piece of header.split(',')) {
		const at = piece.indexOf('=');
		if (at > 0) parts[piece.slice(0, at).trim()] = piece.slice(at + 1).trim();
	}
	const t = parts.t ?? '';
	const sig = parts.v1 ?? '';
	if (!/^\d+$/.test(t) || Math.abs(now - Number(t)) > TOLERANCE_SECONDS) return false;
	const expected = createHmac('sha256', secret).update(`${t}.${rawBody}`).digest('hex');
	const a = Buffer.from(expected, 'utf8');
	const b = Buffer.from(sig, 'utf8');
	return a.length === b.length && timingSafeEqual(a, b);
}
