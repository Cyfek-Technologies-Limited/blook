-- Business onboarding no longer has a Services step, so steps after it move up by one.
UPDATE "Vendor"
SET "onboardingStep" = CASE
  WHEN "onboardingStep" = 3 THEN 2
  WHEN "onboardingStep" > 3 THEN "onboardingStep" - 1
  ELSE "onboardingStep"
END
WHERE "profileType" = 'BUSINESS' AND "onboardingStep" BETWEEN 1 AND 7;

UPDATE "User"
SET "onboardingStep" = CASE
  WHEN "onboardingStep" = 3 THEN 2
  WHEN "onboardingStep" > 3 THEN "onboardingStep" - 1
  ELSE "onboardingStep"
END
WHERE "accountPurpose" = 'BUSINESS' AND "onboardingStep" BETWEEN 1 AND 7;
