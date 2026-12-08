// Remembers the caregiver's name and photo while moving between caregiver pages, so the header never flashes empty.
export const cgCache: { me: { name: string; photo: string | null } | null } = { me: null };
