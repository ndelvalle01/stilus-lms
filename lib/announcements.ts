// Classroom announcements: notices a classroom's teacher posts for everyone in
// it. Students read them; only the teacher and the Admin write them.

export const MAX_TITLE = 150;
export const MAX_BODY = 5000;

// An announcement counts as edited when it was changed more than a minute after it was posted.
export const isEdited = (a: { createdAt: Date; updatedAt: Date }) => a.updatedAt.getTime() - a.createdAt.getTime() > 60_000;

// Pinned first, then newest first.
export const ORDER = [{ pinned: "desc" as const }, { createdAt: "desc" as const }, { id: "desc" as const }];
