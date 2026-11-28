// SPEC-013 step 5 (a placeholder in step 4): the client-side prediction of your own hero — the core's movement code run on your inputs at once and corrected
// from the server's snapshots by ackSeq (the correction eased, never a jump over one cell unless the server teleported him). Client module.
export const PREDICT = Object.freeze({ ready: false });
