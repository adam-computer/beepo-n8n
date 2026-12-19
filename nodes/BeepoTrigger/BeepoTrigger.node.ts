import type {
	IDataObject,
	IHookFunctions,
	INodeType,
	INodeTypeDescription,
	IWebhookFunctions,
	IWebhookResponseData,
} from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';

import { beepoApiRequest, verifyBeepoSignature } from '../Beepo/GenericFunctions';

export { verifyBeepoSignature };

export class BeepoTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Beepo Trigger',
		name: 'beepoTrigger',
		icon: { light: 'file:../../icons/beepo.svg', dark: 'file:../../icons/beepo.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '={{"On " + $parameter["event"]}}',
		description: 'Starts the workflow when someone presses a button or replies in Beepo',
		defaults: { name: 'Beepo Trigger' },
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'beepoApi', required: true }],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: 'webhook',
			},
		],
		properties: [
			{
				displayName: 'Trigger On',
				name: 'event',
				type: 'options',
				options: [
					{
						name: 'Button Pressed',
						value: 'action',
						description: "Someone pressed a button on one of this source's events",
					},
					{
						name: 'Reply',
						value: 'reply',
						description: "Someone wrote in the source's chat or replied to one of its events",
					},
					{
						name: 'New Event',
						value: 'event',
						description: "An event landed in the source's chat, from any source",
					},
				],
				default: 'action',
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: { show: { event: ['action'] } },
				options: [
					{
						displayName: 'Only Buttons With ID',
						name: 'buttonIds',
						type: 'string',
						default: '',
						placeholder: 'approve, reject',
						description: 'Comma-separated button IDs. Other presses are acknowledged but ignored.',
					},
				],
			},
			{
				displayName:
					'Buttons on events from this source need no URL while this trigger is active: presses come here.',
				name: 'notice',
				type: 'notice',
				default: '',
				displayOptions: { show: { event: ['action'] } },
			},
		],
	};

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const staticData = this.getWorkflowStaticData('node');
				const url = this.getNodeWebhookUrl('default');
				const event = this.getNodeParameter('event') as string;
				const response = await beepoApiRequest.call(this, 'GET', '/v1/hooks');
				const hooks = (response.hooks ?? []) as IDataObject[];
				const match = hooks.find(
					(h) => h.url === url && Array.isArray(h.events) && (h.events as string[]).includes(event),
				);
				if (!match) return false;
				staticData.hookId = match.id;
				return true;
			},

			async create(this: IHookFunctions): Promise<boolean> {
				const staticData = this.getWorkflowStaticData('node');
				const url = this.getNodeWebhookUrl('default');
				const event = this.getNodeParameter('event') as string;
				const response = await beepoApiRequest.call(this, 'POST', '/v1/hooks', {
					url,
					events: [event],
				});
				if (!response.id) return false;
				staticData.hookId = response.id;
				return true;
			},

			async delete(this: IHookFunctions): Promise<boolean> {
				const staticData = this.getWorkflowStaticData('node');
				if (staticData.hookId !== undefined) {
					try {
						await beepoApiRequest.call(this, 'DELETE', `/v1/hooks/${staticData.hookId as string}`);
					} catch (error) {
						this.logger.warn(`Beepo: could not remove hook ${String(staticData.hookId)}`, {
							error: (error as Error).message,
						});
						return false;
					}
					delete staticData.hookId;
				}
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const req = this.getRequestObject();
		const credentials = await this.getCredentials('beepoApi');
		const secret = String(credentials.signingSecret ?? '');

		if (secret) {
			const raw = (req as unknown as { rawBody?: Buffer }).rawBody;
			const rawBody = raw ? raw.toString('utf8') : JSON.stringify(req.body);
			const header = this.getHeaderData()['x-beepo-signature'] as string | undefined;
			if (!verifyBeepoSignature(rawBody, header, secret)) {
				const res = this.getResponseObject();
				res.status(401).json({ error: 'bad signature' });
				return { noWebhookResponse: true };
			}
		}

		const body = this.getBodyData();
		const event = this.getNodeParameter('event') as string;

		if (event === 'action') {
			const filter = String((this.getNodeParameter('options', {}) as IDataObject).buttonIds ?? '')
				.split(',')
				.map((s) => s.trim())
				.filter(Boolean);
			if (filter.length > 0 && !filter.includes(String(body.action_id ?? ''))) {
				return { webhookResponse: { ok: true, ignored: true } };
			}
		}

		return {
			workflowData: [this.helpers.returnJsonArray({ ...body, trigger: event })],
		};
	}
}
