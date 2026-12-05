-- Courses whose licence forbids commercial use, and which organizations may use them.

ALTER TABLE "Course" ADD COLUMN "nonCommercial" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Organization" ADD COLUMN "nonCommercialUse" BOOLEAN NOT NULL DEFAULT false;

-- Mark every course whose stored licence is a non-commercial one, whether the
-- licence is held as its name ("...NonCommercial...") or as its address ("by-nc-sa").
UPDATE "Course" SET "nonCommercial" = true
WHERE "license" ILIKE '%noncommercial%' OR "license" ILIKE '%non-commercial%' OR "license" ~* '(^|[^a-z])nc([^a-z]|$)';

-- The site keeps working as it does today: the home organization goes on
-- seeing every course until its Admin switches this off. Organizations added
-- later start without these courses.
UPDATE "Organization" SET "nonCommercialUse" = true WHERE "isHome";
