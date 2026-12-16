// Bindings and variables available to the room Worker (see wrangler.jsonc).
declare namespace Cloudflare {
  interface Env {
    JigsawRoom: DurableObjectNamespace;
    TurnRoom: DurableObjectNamespace;
    CharadesRoom: DurableObjectNamespace;
    RockRoom: DurableObjectNamespace;
    /** Comma-separated site origins allowed to open rooms. */
    ALLOWED_ORIGINS: string;
  }
}
