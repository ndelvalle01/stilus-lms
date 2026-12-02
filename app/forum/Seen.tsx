"use client";

import { useEffect } from "react";
import { markForumSeen } from "./actions";

// Records that the person has opened the forum, once the page is on screen.
// The "New" marks stay for this visit and are gone on the next.
export default function Seen({ classroomId }: { classroomId: number }) {
  useEffect(() => {
    void markForumSeen(classroomId);
  }, [classroomId]);
  return null;
}
