import { redirect } from "next/navigation";

// Accounts are created by a teacher or the Admin, so there is no public
// registration. Anyone who lands here is sent to the sign-in page.
export default function Page() {
  redirect("/login");
}
