/** Cómo va alguien en «Juega con Ohara» (components/start). Sin sesión = null. */
export type LinkStatus = {
  /** Su Palmstreet ya vinculado. */
  linked: { username: string } | null;
  /** Ya pidió su código y falta escribirlo en el live. */
  pending: { username: string; avatarUrl: string | null; code: string } | null;
  /** Otra cuenta de Ohara vinculó primero ese Palmstreet. */
  taken: { username: string } | null;
  /** Ya vinculó y no ha reclamado sus Berries. */
  bonus: boolean;
};

/** Lo que el servidor ya sabe al pintar la página: así el banner sale bien desde el principio, sin brincos. */
export type StartInitial = { name: string; status: LinkStatus } | null;
