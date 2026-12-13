import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class BeepoApi implements ICredentialType {
	name = 'beepoApi';

	displayName = 'Beepo API';

	icon: Icon = { light: 'file:../icons/beepo.svg', dark: 'file:../icons/beepo.dark.svg' };

	documentationUrl = 'https://github.com/adam-computer/beepo-n8n#readme';

	properties: INodeProperties[] = [
		{
			displayName: 'Source Token',
			name: 'token',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			placeholder: 'beepo_tk_…',
			description:
				'The token of a Beepo source. In the Beepo app open Sources › Add source › n8n, or copy it from an existing source.',
		},
		{
			displayName: 'Signing Secret',
			name: 'signingSecret',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			placeholder: 'beepo_sk_…',
			description:
				"Optional. The source's signing secret. When set, the Beepo Trigger rejects requests that Beepo did not sign.",
		},
		{
			displayName: 'API URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://api.beepo.dev',
			description: 'Leave as is unless Beepo support asks you to change it',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.token}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl.replace(/\\/+$/, "")}}',
			url: '/v1/me',
			method: 'GET',
		},
	};
}
