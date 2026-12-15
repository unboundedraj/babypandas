// Bindings and variables available to the room Worker (see wrangler.jsonc).
declare namespace Cloudflare {
  interface Env {
    JigsawRoom: DurableObjectNamespace;
    TurnRoom: DurableObjectNamespace;
    CharadesRoom: DurableObjectNamespace;
    RelayBudget: DurableObjectNamespace<import("./server").RelayBudget>;
    /** Cloudflare account id (not secret). */
    CF_ACCOUNT_ID?: string;
    /** Secrets (wrangler secret put): the TURN key, and an API token with Account Analytics: Read. */
    TURN_KEY_ID?: string;
    TURN_KEY_API_TOKEN?: string;
    CF_ANALYTICS_TOKEN?: string;
    /** Comma-separated site origins allowed to open rooms. */
    ALLOWED_ORIGINS: string;
  }
}
