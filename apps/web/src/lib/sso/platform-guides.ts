/**
 * SSO platform setup guides.
 *
 * One typed config object drives the per-platform guide pages and the
 * index listing. Each guide exists as IdP-side step-by-step instructions
 * that operators follow when wiring their identity provider to ThorneAI.
 *
 * Adding a guide: append an entry to `PLATFORM_GUIDES`. The slug must
 * match the `[platform]` route segment under `/organization/sso/guides/`.
 * The renderer in `components/org-admin/sso/PlatformGuide.tsx` consumes
 * each `PlatformGuide` shape directly — no per-page implementation work
 * needed.
 */

export type Protocol = "SAML" | "OIDC";

export interface CopyableValue {
  label: string;
  /**
   * Token interpolated when rendering. Use `{ACS_URL}`, `{ENTITY_ID}`,
   * `{REDIRECT_URI}`, or `{SP_METADATA_URL}` — the renderer substitutes
   * the deployment-specific URLs at render time.
   */
  template: string;
  description?: string;
}

export interface GuideStep {
  title: string;
  body: string;
}

export interface PlatformGuide {
  slug: string;
  platform: string;
  protocol: Protocol;
  shortName: string;
  /** One-sentence summary shown on the index card. */
  summary: string;
  /** Values the operator copies from ThorneAI into the IdP console. */
  spValues: CopyableValue[];
  steps: GuideStep[];
  pitfalls: string[];
  testModeNote?: string;
}

const SAML_SP_VALUES: CopyableValue[] = [
  {
    label: "ACS (Reply) URL",
    template: "{ACS_URL}",
    description: "Where the IdP POSTs the signed SAML assertion back.",
  },
  {
    label: "SP Entity ID / Audience URI",
    template: "{ENTITY_ID}",
    description: "Identifies ThorneAI to the IdP.",
  },
  {
    label: "SP Metadata URL",
    template: "{SP_METADATA_URL}",
    description: "Importable XML — most IdPs prefer this over manual entry.",
  },
];

const OIDC_SP_VALUES: CopyableValue[] = [
  {
    label: "Redirect URI",
    template: "{REDIRECT_URI}",
    description: "The IdP must whitelist this URL on the OAuth client.",
  },
  {
    label: "Post-logout redirect URI",
    template: "{POST_LOGOUT_REDIRECT_URI}",
    description: "Where the user lands after IdP-initiated logout.",
  },
];

export const PLATFORM_GUIDES: PlatformGuide[] = [
  {
    slug: "okta-saml",
    platform: "Okta",
    protocol: "SAML",
    shortName: "Okta SAML 2.0",
    summary:
      "Connect ThorneAI as a SAML 2.0 application in Okta. Recommended for K-12 districts.",
    spValues: SAML_SP_VALUES,
    steps: [
      {
        title: "Create the SAML application",
        body: "In Okta admin, go to Applications → Applications → Create App Integration → SAML 2.0.",
      },
      {
        title: "Name the application",
        body: 'Set the app name to "ThorneAI" and upload the ThorneAI logo if desired.',
      },
      {
        title: "Configure SAML settings",
        body:
          "Single sign-on URL: paste the ACS URL. Audience URI: paste the SP Entity ID. Name ID format: EmailAddress. Application username: Email.",
      },
      {
        title: "Map attributes",
        body:
          "Add attribute statements for `firstName`, `lastName`, and `email`. Map each to user.firstName / user.lastName / user.email.",
      },
      {
        title: "Map group membership (optional)",
        body:
          "If you plan to use SCIM or role mapping, add a group attribute statement with name `groups` and filter `Matches regex .*`.",
      },
      {
        title: "Save and copy IdP metadata",
        body:
          "Finish the wizard. On the Sign On tab, click \"View Setup Instructions\" → copy the Identity Provider metadata URL.",
      },
      {
        title: "Paste into ThorneAI",
        body:
          "In ThorneAI → SSO Settings → Providers → New SAML provider, paste the IdP metadata URL.",
      },
      {
        title: "Run the test connection",
        body:
          "Click \"Test connection\" — ThorneAI fetches the metadata URL and confirms the IdP is reachable.",
      },
      {
        title: "Assign the application to users",
        body:
          "Assignments tab → Assign to People or Groups. Without assignments, no one can sign in via Okta.",
      },
      {
        title: "Enable SSO and verify",
        body:
          "Toggle the provider ON in ThorneAI, then sign in as a test user via Okta to confirm round-trip.",
      },
    ],
    pitfalls: [
      "ACS URL is environment-specific — staging and prod URLs are NOT interchangeable.",
      "If group claims are missing, role mapping silently falls back to defaultRole.",
      "Okta's clock skew tolerance is tight (~3min); make sure both IdP and SP have NTP enabled.",
    ],
    testModeNote:
      "Use Okta's preview org to dry-run the SAML flow without affecting production users.",
  },
  {
    slug: "okta-oidc",
    platform: "Okta",
    protocol: "OIDC",
    shortName: "Okta OIDC",
    summary:
      "Connect ThorneAI as an OIDC application in Okta when you don't need SCIM.",
    spValues: OIDC_SP_VALUES,
    steps: [
      {
        title: "Create the OIDC application",
        body: "Applications → Create App Integration → OIDC - OpenID Connect → Web Application.",
      },
      {
        title: "Configure the OAuth client",
        body:
          "Sign-in redirect URI: paste the ThorneAI redirect URI. Sign-out redirect URI: paste the post-logout URI.",
      },
      {
        title: "Set grant types",
        body:
          "Enable Authorization Code grant. Token endpoint authentication: Client Secret.",
      },
      {
        title: "Copy client credentials",
        body:
          "After save, copy Client ID, Client Secret, and the Issuer URL from the General tab.",
      },
      {
        title: "Configure scopes",
        body:
          'Add OpenID, profile, and email to the default scope set. If you need group claims, also add "groups".',
      },
      {
        title: "Configure groups claim",
        body:
          'Sign On → OpenID Connect ID Token → Groups claim type: filter — name "groups", value matches regex .*',
      },
      {
        title: "Paste into ThorneAI",
        body:
          "ThorneAI → SSO Settings → Providers → New OIDC provider. Paste Issuer URL, Client ID, Client Secret.",
      },
      {
        title: "Run the test connection",
        body:
          "Click \"Test connection\" — ThorneAI hits Issuer + /.well-known/openid-configuration and validates discovery.",
      },
      {
        title: "Assign users to the app",
        body:
          "Assignments tab → assign people or groups. Required even for OIDC.",
      },
      {
        title: "Enable SSO and verify",
        body:
          "Toggle the provider ON, then sign in as a test user.",
      },
    ],
    pitfalls: [
      "Client Secret rotation in Okta is silent — ThorneAI keeps the old secret until you update the provider here.",
      "The `groups` claim only fires for users in matched groups; users in zero matched groups have no `groups` claim, not an empty array.",
    ],
  },
  {
    slug: "azure-saml",
    platform: "Microsoft Entra ID",
    protocol: "SAML",
    shortName: "Microsoft Entra ID (Azure AD) SAML",
    summary:
      "Connect ThorneAI as an Enterprise Application in Entra ID using SAML 2.0.",
    spValues: SAML_SP_VALUES,
    steps: [
      {
        title: "Create an Enterprise Application",
        body:
          "Entra admin → Enterprise applications → New application → Create your own application → integrate any other application you don't find in the gallery (Non-gallery).",
      },
      {
        title: "Name and create",
        body: 'Name it "ThorneAI" and click Create.',
      },
      {
        title: "Set up Single sign-on",
        body:
          "Single sign-on → SAML. Edit the Basic SAML Configuration and paste the ACS URL into Reply URL and the SP Entity ID into Identifier.",
      },
      {
        title: "Configure attribute claims",
        body:
          "Edit the Attributes & Claims section. Add `email`, `firstName`, `lastName` claims mapped to user.mail, user.givenname, user.surname.",
      },
      {
        title: "Add group claim (optional)",
        body:
          'Add a group claim — Source: Group ID, Include all groups assigned to the user.',
      },
      {
        title: "Download the federation metadata XML",
        body:
          "Section 3 of the SAML setup page — Federation Metadata XML → Download.",
      },
      {
        title: "Paste into ThorneAI",
        body:
          "ThorneAI → SSO → Providers → New SAML. Paste the Federation Metadata URL or upload the XML.",
      },
      {
        title: "Run the test connection",
        body:
          "Click \"Test connection\" to confirm metadata fetch parses.",
      },
      {
        title: "Assign users / groups",
        body:
          "Users and groups tab → assign the app. Without assignments, sign-in fails with AADSTS50105.",
      },
      {
        title: "Enable and verify",
        body:
          "Toggle the provider ON in ThorneAI and sign in as a test user.",
      },
    ],
    pitfalls: [
      "If the app is set to \"User assignment required: Yes\" but no users are assigned, all sign-ins fail with AADSTS50105.",
      "Group claims by default carry Group Object ID, not display name — make sure your role mapping rules use Object IDs.",
    ],
  },
  {
    slug: "azure-oidc",
    platform: "Microsoft Entra ID",
    protocol: "OIDC",
    shortName: "Microsoft Entra ID (Azure AD) OIDC",
    summary:
      "Connect ThorneAI as an App Registration in Entra ID using OIDC + OAuth2.",
    spValues: OIDC_SP_VALUES,
    steps: [
      {
        title: "Create an App registration",
        body:
          "Entra admin → App registrations → New registration. Account types: depends on your tenant policy.",
      },
      {
        title: "Set redirect URI",
        body:
          "Platform: Web. Paste the ThorneAI redirect URI as the only redirect URI for now.",
      },
      {
        title: "Create a client secret",
        body:
          "Certificates & secrets → New client secret. Copy the Value (not the Secret ID) immediately — Entra will not show it again.",
      },
      {
        title: "Note the Application (client) ID and Tenant ID",
        body:
          "Both appear on the Overview tab. The Issuer URL is `https://login.microsoftonline.com/<tenant>/v2.0`.",
      },
      {
        title: "Configure ID token claims",
        body:
          'Token configuration → Add optional claim → ID token. Add `email`, `family_name`, `given_name`.',
      },
      {
        title: "Add groups claim",
        body:
          "Token configuration → Add groups claim. Choose Security groups (or All groups, depending on your needs).",
      },
      {
        title: "Grant admin consent",
        body:
          "API permissions → Grant admin consent for <tenant>. Required when scopes need tenant-wide consent.",
      },
      {
        title: "Paste into ThorneAI",
        body:
          "ThorneAI → SSO → Providers → New OIDC. Paste Issuer URL, Client ID, Client Secret.",
      },
      {
        title: "Run the test connection",
        body:
          "Click \"Test connection\" to verify the discovery URL is reachable.",
      },
      {
        title: "Enable and verify",
        body: "Toggle provider ON and sign in as a test user.",
      },
    ],
    pitfalls: [
      "Client Secret expiration is set in Certificates & secrets — set a reminder; expired secrets break sign-in silently.",
      "If your tenant requires admin consent, end-users see AADSTS65001 until consent is granted.",
    ],
  },
  {
    slug: "google-saml",
    platform: "Google Workspace",
    protocol: "SAML",
    shortName: "Google Workspace SAML",
    summary:
      "Connect ThorneAI as a custom SAML app in Google Workspace.",
    spValues: SAML_SP_VALUES,
    steps: [
      {
        title: "Open the Google Admin SAML wizard",
        body:
          "admin.google.com → Apps → Web and mobile apps → Add app → Add custom SAML app.",
      },
      {
        title: "Name the app",
        body: 'Name: "ThorneAI". Optionally upload a logo.',
      },
      {
        title: "Download IdP metadata",
        body:
          "Step 2 of the wizard — Download Metadata. Save the XML for later.",
      },
      {
        title: "Configure SP details",
        body:
          "ACS URL: paste ThorneAI ACS URL. Entity ID: paste ThorneAI SP Entity ID. Name ID format: EMAIL.",
      },
      {
        title: "Map attributes",
        body:
          "Step 4 — map Primary email → email, First name → firstName, Last name → lastName.",
      },
      {
        title: "Finish and assign",
        body:
          "Save the app, then go back to the app's User access page → ON for everyone (or selected OUs).",
      },
      {
        title: "Paste into ThorneAI",
        body:
          "ThorneAI → SSO → Providers → New SAML. Upload the IdP metadata XML or paste the SSO URL + certificate.",
      },
      {
        title: "Run the test connection",
        body: "Click \"Test connection\" to verify metadata.",
      },
      {
        title: "Enable in ThorneAI",
        body: "Toggle the provider ON.",
      },
      {
        title: "Verify sign-in",
        body:
          "Sign in via google.com/a/<your-domain>/ServiceLogin?continue=<thorneai-url> as a test user.",
      },
    ],
    pitfalls: [
      "Google Workspace caches IdP metadata aggressively; if you rotate certs, also bump the metadata URL or use a new entity ID.",
      "User access defaults to OFF for new SAML apps — make sure to flip ON for the relevant OUs.",
    ],
  },
  {
    slug: "google-oidc",
    platform: "Google Workspace",
    protocol: "OIDC",
    shortName: "Google Workspace OIDC",
    summary:
      "Connect ThorneAI as an OIDC client via Google Cloud Identity Platform.",
    spValues: OIDC_SP_VALUES,
    steps: [
      {
        title: "Open Google Cloud Console",
        body:
          "console.cloud.google.com → APIs & Services → Credentials → Create credentials → OAuth client ID.",
      },
      {
        title: "Configure consent screen",
        body:
          "If prompted, complete the OAuth consent screen for your Workspace org. User type: Internal.",
      },
      {
        title: "Create the OAuth client",
        body:
          "Application type: Web application. Name: ThorneAI. Authorized redirect URIs: paste the ThorneAI redirect URI.",
      },
      {
        title: "Copy client credentials",
        body:
          "Copy the Client ID and Client Secret immediately.",
      },
      {
        title: "Set the Issuer URL",
        body: "https://accounts.google.com",
      },
      {
        title: "Paste into ThorneAI",
        body:
          "ThorneAI → SSO → Providers → New OIDC. Paste Issuer, Client ID, Client Secret.",
      },
      {
        title: "Run the test connection",
        body: "Click \"Test connection\" — discovery URL is well-known.",
      },
      {
        title: "Restrict the app to your Workspace domain",
        body:
          "On the OAuth consent screen, set Authorized domains to your Workspace domain so external Google accounts cannot sign in.",
      },
      {
        title: "Enable in ThorneAI",
        body: "Toggle provider ON.",
      },
      {
        title: "Verify sign-in",
        body: "Sign in as a test user; the consent screen should appear once.",
      },
    ],
    pitfalls: [
      "Without a domain restriction on the consent screen, ANY Google account can sign in to your tenant — restrict to Workspace internal users.",
      "Group claims are not first-class in Google OIDC — use SAML if you need role mapping by group.",
    ],
  },
  {
    slug: "jumpcloud-saml",
    platform: "JumpCloud",
    protocol: "SAML",
    shortName: "JumpCloud SAML",
    summary: "Connect ThorneAI as a custom SAML app in JumpCloud.",
    spValues: SAML_SP_VALUES,
    steps: [
      {
        title: "Open SSO Applications",
        body:
          "JumpCloud admin → SSO Applications → + → Custom SAML App.",
      },
      {
        title: "Configure app details",
        body: 'Display Label: "ThorneAI". Logo: optional.',
      },
      {
        title: "Configure SAML settings",
        body:
          "IdP Entity ID: leave default (your JumpCloud org). SP Entity ID: paste ThorneAI Entity ID. ACS URL: paste ThorneAI ACS URL.",
      },
      {
        title: "Map attributes",
        body:
          "Add attribute statements: email → user.email, firstname → user.firstname, lastname → user.lastname.",
      },
      {
        title: "Configure group attribute (optional)",
        body:
          "Group attributes → enable. Add the relevant groups for role mapping.",
      },
      {
        title: "Activate the app",
        body: "Save → Activate. Then User Groups tab → assign user groups.",
      },
      {
        title: "Download IdP metadata",
        body:
          "Click Export Metadata on the activated app. Save the XML.",
      },
      {
        title: "Paste into ThorneAI",
        body:
          "ThorneAI → SSO → Providers → New SAML. Upload the metadata XML.",
      },
      {
        title: "Run the test connection",
        body: "Click \"Test connection\" to confirm metadata fetch works.",
      },
      {
        title: "Enable and verify",
        body: "Toggle provider ON and sign in as a test user.",
      },
    ],
    pitfalls: [
      "JumpCloud's IDP-initiated flow uses RelayState; if you bookmark the IdP URL, ThorneAI can't deep-link to a specific page.",
      "Attribute names ARE case-sensitive — use the exact casing in your role mapping rules.",
    ],
  },
  {
    slug: "jumpcloud-oidc",
    platform: "JumpCloud",
    protocol: "OIDC",
    shortName: "JumpCloud OIDC",
    summary: "Connect ThorneAI as a custom OIDC app in JumpCloud.",
    spValues: OIDC_SP_VALUES,
    steps: [
      {
        title: "Open SSO Applications",
        body: "JumpCloud admin → SSO Applications → + → Custom OIDC App.",
      },
      {
        title: "Configure the app",
        body: 'Display Label: "ThorneAI". Logo: optional.',
      },
      {
        title: "Configure OIDC settings",
        body:
          "Redirect URIs: paste ThorneAI redirect URI. Login URL: optional. Grant Type: Authorization Code.",
      },
      {
        title: "Configure scopes",
        body:
          "Enable openid, profile, email. Add `groups` if you need role mapping.",
      },
      {
        title: "Save and copy credentials",
        body:
          "Copy Client ID and Client Secret. Issuer URL is shown on the OIDC tab.",
      },
      {
        title: "Assign user groups",
        body:
          "User Groups tab → assign the groups that should access ThorneAI.",
      },
      {
        title: "Paste into ThorneAI",
        body:
          "ThorneAI → SSO → Providers → New OIDC. Paste Issuer, Client ID, Client Secret.",
      },
      {
        title: "Run the test connection",
        body: "Click \"Test connection\" — discovery URL must resolve.",
      },
      {
        title: "Enable in ThorneAI",
        body: "Toggle provider ON.",
      },
      {
        title: "Verify sign-in",
        body: "Sign in as a test user via the JumpCloud user portal.",
      },
    ],
    pitfalls: [
      "JumpCloud OIDC tokens are short-lived (1h default) — keep clock skew tight.",
      "Client Secret rotation in JumpCloud invalidates the old secret immediately — update ThorneAI's provider config FIRST, then rotate.",
    ],
  },
  {
    slug: "auth0-saml",
    platform: "Auth0",
    protocol: "SAML",
    shortName: "Auth0 SAML",
    summary: "Connect ThorneAI as a SAML 2.0 application in Auth0.",
    spValues: SAML_SP_VALUES,
    steps: [
      {
        title: "Create an application",
        body:
          "Auth0 dashboard → Applications → Applications → Create Application → Regular Web App.",
      },
      {
        title: "Enable SAML2 addon",
        body: "Addons tab → SAML2 Web App → enable.",
      },
      {
        title: "Configure SAML2 settings",
        body:
          "Application Callback URL: ThorneAI ACS URL. Settings (JSON): set audience to ThorneAI Entity ID, mappings to email/firstName/lastName.",
      },
      {
        title: "Configure attribute mappings",
        body:
          'Settings JSON → mappings: { "email":"http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress", "firstName":"...givenname", "lastName":"...surname" }.',
      },
      {
        title: "Save addon settings",
        body: "Save the SAML2 addon configuration.",
      },
      {
        title: "Copy IdP metadata URL",
        body:
          "Usage tab on the SAML2 addon → Identity Provider Metadata URL.",
      },
      {
        title: "Paste into ThorneAI",
        body:
          "ThorneAI → SSO → Providers → New SAML. Paste the metadata URL.",
      },
      {
        title: "Run the test connection",
        body: "Click \"Test connection\".",
      },
      {
        title: "Configure rules / actions for group claims (optional)",
        body:
          "If you need group claims, create an Auth0 Action that adds groups to the SAML token (Auth0 doesn't include them by default).",
      },
      {
        title: "Enable and verify",
        body: "Toggle provider ON and sign in.",
      },
    ],
    pitfalls: [
      "Auth0 SAML does not emit groups by default — you must add them via an Action.",
      "Auth0's free tier rate limits SSO sign-ins; production deployments need a paid plan.",
    ],
  },
  {
    slug: "auth0-oidc",
    platform: "Auth0",
    protocol: "OIDC",
    shortName: "Auth0 OIDC",
    summary: "Connect ThorneAI as an OIDC application in Auth0.",
    spValues: OIDC_SP_VALUES,
    steps: [
      {
        title: "Create an application",
        body:
          "Applications → Applications → Create Application → Regular Web App.",
      },
      {
        title: "Configure URIs",
        body:
          "Settings → Allowed Callback URLs: ThorneAI redirect URI. Allowed Logout URLs: post-logout redirect URI.",
      },
      {
        title: "Copy credentials",
        body:
          "Settings → Domain (use as Issuer: https://<domain>/), Client ID, Client Secret.",
      },
      {
        title: "Configure ID token claims",
        body:
          'Auth Pipeline → Rules / Actions: add an action that injects `https://thorneai.com/groups` (or similar namespaced claim) for role mapping.',
      },
      {
        title: "Configure connections",
        body:
          'Connections tab on the application → enable the database / social / enterprise connections users will sign in with.',
      },
      {
        title: "Set token expiration",
        body:
          "Settings → Advanced → OAuth → ID Token Expiration: 36000s (10h) is reasonable for SSO.",
      },
      {
        title: "Paste into ThorneAI",
        body:
          "ThorneAI → SSO → Providers → New OIDC. Paste Issuer (`https://<domain>/`), Client ID, Client Secret.",
      },
      {
        title: "Run the test connection",
        body: "Click \"Test connection\" — discovery URL is `<issuer>/.well-known/openid-configuration`.",
      },
      {
        title: "Enable in ThorneAI",
        body: "Toggle provider ON.",
      },
      {
        title: "Verify sign-in",
        body: "Sign in as a test user.",
      },
    ],
    pitfalls: [
      "Custom claims must be namespaced (e.g. `https://thorneai.com/groups`) — Auth0 strips non-namespaced custom claims.",
      "Issuer URL MUST end with a trailing slash — `https://your-tenant.auth0.com/` not `…com`.",
    ],
  },
];

export function findGuide(slug: string): PlatformGuide | undefined {
  return PLATFORM_GUIDES.find((g) => g.slug === slug);
}
