import * as samlify from "samlify";

const saml = (
  "setSchemaValidator" in samlify
    ? samlify
    : (samlify as unknown as { default: typeof samlify }).default
) as typeof samlify;

saml.setSchemaValidator({
  validate: async () => "SUCCESS_VALIDATE_XML",
});

export const TEST_IDP_ENTITY_ID = "https://idp.enterprise.example/metadata";
export const TEST_IDP_SSO_URL = "https://idp.enterprise.example/sso";
export const TEST_IDP_SLO_URL = "https://idp.enterprise.example/slo";
export const SAML_NAME_ID_FORMAT =
  "urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress";

export const TEST_IDP_PRIVATE_KEY = `-----BEGIN PRIVATE KEY-----
MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC17dlnqIstbFwJ
vNyuY+oo3XEcexriB13nMKA7GU7dV8pNYowgSh8aJiI+AkTJLg53Lm/xFMJnrAl7
HsrdMpCQFJoSnv3aierS+2kQsJIIE0i5jPg3X0RxOFbGzCmy72+UJhyrvSsCrTXM
QbxtAZa+woqUkqaahycj9a+R6rG2d81qHArxEFI98OmF29lnFJGRaBbdAk7sf3PU
oHqmXOZDDt0JoIrAiAOIJC40bb3ZGezyBGziG8ktxznhlpk8RjOluzolH3796S9a
TIxqP2dQveykov3RRyq+PoaYJpaE3/YhxDyEQ4oo5x1wmri6nNNheokGMRjHf+tF
C/puZzb9AgMBAAECggEBAKCtHXqgb7NBZZQwGhNnKRLIaLLHwvlnmjaqSomHk5CH
jaOE6s9Fx2xXy5xKcqffpmT6PWGFfSEE3ya/DloH44dsuprBkuAlOKD37FYSLBc3
uN4vs7VrzU3VfUZ8YEOpljkY4++F1eu6QK5STHFVmuaFeNE5KC2IOjhXL6XGywek
DbS397h0poH8irF4QbkSJ7jYLvYeddXKF+C2RekQ/IYDM+MzAbl8vxdDcLQO/QOG
l/KythLeePhd7RhGTakPwIHHYZLm9nOxl1lDe1dWRUq60ooFuJty2XgNne7Rgpl2
2ghhyF0/1dnM8tFpUUPjNiqA/h2sNQk6Oue7UD3qYaECgYEA8e8cA29PQcN+dutW
KtkWcykS/k6BEHCdypfvRlU411Z7qL107n45zqJ0bre6ieEXlnnQOrr8L6QVdlAp
1msMLPH6a4grk9qHVYqgKO1RLaZEN16QhZLhp8UGsVSMKvHqbqmPlkYVy7Ei67NE
N1mYZezAOeuQKHrxKqwXtyevJFUCgYEAwIGj6Y2maGyZTdGNPn2zCF0tqHdyU3FZ
2FrQ0PbuuGdr30ZlAZtZWGQDuIBOVtT8dky03NDBdI8Zfu7g1uZhIXMGZRmT953c
LseSSoEIQ6qAX0ay9IDiK6YaaqhjuaWJnivNKy5N26bKjBaeCI7/7wZvG9Fjk7xA
ZW75yp+zMAkCgYAjiANsObfBJ8319yAjkNhsN1cTxEHOQUvbSi8Y/EEp1wi4QoLe
1+jzgQZqkE80GrvVHLTJO1b4RDfmtWU/mV8jZrJpgokr4MdJd9+HwzrN4oJYQ2ok
Q+siMZyHBKzFTdwpPnvZDRf8X1qKlTxqiJ0KMxgUKZV1bIDozHd7LbfaNQKBgCS+
WefxRor194j372q3GV4GUvmt2t98aja2ltbb2xLNgrR6PjtBSJtrc55atxkxzAJU
f80J93LlAWvN8pJyJKX6y4SujiScN/Oh2hVobYhk2d3Vo8CxfPnx2Wb0PxynMQ5E
tAOC8g9z1YNJqd5eVRFte/WmUMhZDT2PIhR/yPbpAoGARinHJvvNsQyOb4c6zZff
Tum9tB6FMSwDTnWb0f1u1JeAJfsdeRifRC1/hBYqDcTvwK+/aEkM4HOZzUbF3neG
XvaimvwaZfpM8OjuOo4gmIJawbI0mTh7rKaVwDVeIFY/G9IHe9XU/f+BOdhGXJ+K
Z3J+ARwEgxhZkxeZNcH8Cqc=
-----END PRIVATE KEY-----`;

export const TEST_IDP_CERT = `-----BEGIN CERTIFICATE-----
MIICvjCCAaYCCQDHERLavs4GDjANBgkqhkiG9w0BAQsFADAhMR8wHQYDVQQDDBZ0
aG9ybmVhaS1zYW1sLXRlc3QtaWRwMB4XDTI2MDQyNjE1NTE1NloXDTM2MDQyMzE1
NTE1NlowITEfMB0GA1UEAwwWdGhvcm5lYWktc2FtbC10ZXN0LWlkcDCCASIwDQYJ
KoZIhvcNAQEBBQADggEPADCCAQoCggEBALXt2Weoiy1sXAm83K5j6ijdcRx7GuIH
XecwoDsZTt1Xyk1ijCBKHxomIj4CRMkuDncub/EUwmesCXseyt0ykJAUmhKe/dqJ
6tL7aRCwkggTSLmM+DdfRHE4VsbMKbLvb5QmHKu9KwKtNcxBvG0Blr7CipSSppqH
JyP1r5HqsbZ3zWocCvEQUj3w6YXb2WcUkZFoFt0CTux/c9SgeqZc5kMO3QmgisCI
A4gkLjRtvdkZ7PIEbOIbyS3HOeGWmTxGM6W7OiUffv3pL1pMjGo/Z1C97KSi/dFH
Kr4+hpgmloTf9iHEPIRDiijnHXCauLqc02F6iQYxGMd/60UL+m5nNv0CAwEAATAN
BgkqhkiG9w0BAQsFAAOCAQEADSbTz1UI7ALsBx30agoo5SQZj49gp8iHYwuCKutO
jr3eP5WMkbtO2E5y4bksjeulzc9qQpYXYzNVQdGyeF43iwRRWRANgr/8ADe5ZzjK
e47Jm70lHzlkjYmq4pD+6Lanr3jtgB8x36dkSRPuD0MX52J658tt6RXZwFOF6DaC
ugD1Dq3cTGnbOoMYuFpNoCBT2c4KMLILRtKxdBU8tqcZYc1Uu//gCtO2U5cb8Fkz
eWnrolVAhmUk3uHbEX3OUpiOd8AIEuMAdafyE0+kWqYKhdCDSdkrRW1TZXCW1Ck4
fwO7Fxe4hfP6GwpPJXbXbB/D3SW2dlWT/gKd4K9ZvfIdxw==
-----END CERTIFICATE-----`;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function buildSpMetadata(options: {
  entityId: string;
  assertionConsumerServiceUrl: string;
}) {
  const entityId = escapeXml(options.entityId);
  const acsUrl = escapeXml(options.assertionConsumerServiceUrl);
  return [
    `<EntityDescriptor xmlns="urn:oasis:names:tc:SAML:2.0:metadata" entityID="${entityId}">`,
    `<SPSSODescriptor AuthnRequestsSigned="false" WantAssertionsSigned="true" protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol">`,
    `<NameIDFormat>${SAML_NAME_ID_FORMAT}</NameIDFormat>`,
    `<AssertionConsumerService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST" Location="${acsUrl}" index="0" isDefault="true"/>`,
    `</SPSSODescriptor>`,
    `</EntityDescriptor>`,
  ].join("");
}

export function buildSamlConfig(options: {
  authBaseUrl: string;
  providerId: string;
  callbackUrl?: string;
  idpSsoUrl?: string;
}) {
  const issuer = `${options.authBaseUrl}/saml/${options.providerId}/metadata`;
  const acsUrl = `${options.authBaseUrl}/api/auth/sso/saml2/sp/acs/${options.providerId}`;
  const idpSsoUrl = options.idpSsoUrl ?? TEST_IDP_SSO_URL;
  return {
    issuer,
    entryPoint: idpSsoUrl,
    cert: TEST_IDP_CERT,
    callbackUrl: options.callbackUrl ?? "http://localhost:3000/dashboard",
    idpMetadata: {
      entityID: TEST_IDP_ENTITY_ID,
      cert: TEST_IDP_CERT,
      singleSignOnService: [
        {
          Binding: "urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect",
          Location: idpSsoUrl,
        },
      ],
      singleLogoutService: [
        {
          Binding: "urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect",
          Location: TEST_IDP_SLO_URL,
        },
      ],
    },
    spMetadata: {
      entityID: issuer,
      metadata: buildSpMetadata({
        entityId: issuer,
        assertionConsumerServiceUrl: acsUrl,
      }),
    },
    wantAssertionsSigned: true,
    identifierFormat: SAML_NAME_ID_FORMAT,
    mapping: {
      id: "nameID",
      email: "email",
      name: "displayName",
      extraFields: {
        groups: "groups",
      },
    },
  };
}

export function buildSamlServiceProvider(options: {
  authBaseUrl: string;
  providerId: string;
}) {
  const issuer = `${options.authBaseUrl}/saml/${options.providerId}/metadata`;
  return saml.ServiceProvider({
    entityID: issuer,
    assertionConsumerService: [
      {
        Binding: "urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST",
        Location: `${options.authBaseUrl}/api/auth/sso/saml2/sp/acs/${options.providerId}`,
      },
    ],
    wantMessageSigned: true,
    nameIDFormat: [SAML_NAME_ID_FORMAT],
  });
}

export function buildSamlIdentityProvider() {
  return saml.IdentityProvider({
    entityID: TEST_IDP_ENTITY_ID,
    privateKey: TEST_IDP_PRIVATE_KEY,
    signingCert: TEST_IDP_CERT,
    singleSignOnService: [
      {
        Binding: "urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect",
        Location: TEST_IDP_SSO_URL,
      },
    ],
    singleLogoutService: [
      {
        Binding: "urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect",
        Location: TEST_IDP_SLO_URL,
      },
    ],
  });
}

export async function createSignedSamlResponse(options: {
  authBaseUrl: string;
  providerId: string;
  idpRedirectUrl: string;
  email: string;
  relayState?: string | null;
}) {
  const redirectUrl = new URL(options.idpRedirectUrl);
  const sp = buildSamlServiceProvider(options);
  const idp = buildSamlIdentityProvider();
  const requestInfo = await idp.parseLoginRequest(sp, "redirect", {
    query: Object.fromEntries(redirectUrl.searchParams),
  });
  const response = await idp.createLoginResponse(
    sp,
    requestInfo,
    "post",
    { email: options.email },
    undefined,
    false,
    options.relayState ?? redirectUrl.searchParams.get("RelayState") ?? "",
  );

  return {
    samlResponse: response.context as string,
    requestId: requestInfo.extract.request.id as string,
    relayState: redirectUrl.searchParams.get("RelayState"),
  };
}
