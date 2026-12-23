# Our recipes

A private recipe box for two people, built for a phone: https://jrhill03.github.io/recipe-app/

The app is a static site on GitHub Pages. Recipes, photos and accounts are in Supabase, and Gemini reads scanned pages and websites.

This repository holds only code: no recipes, photos, email addresses or private keys.

## Try it with sample recipes

    npm install
    npm run dev:sample

## Setting it up

1. **Gemini key.** In Supabase, save it as an Edge Function secret named `GEMINI_API_KEY`.
2. **Database and recipe reader.** In Supabase, under Project Settings > Integrations, connect this repository with working directory `.` and "Deploy to production" on for `main`. Each push to `main` then applies new files in `supabase/migrations` and deploys the function.
3. **People.** Under Authentication, turn off "Allow new users to sign up". Add each person under Users, with "Auto Confirm User" ticked. Then add the same email addresses to the `members` table.
4. **App.** Put the Project URL and publishable key in `src/config.ts`. In the repository's Settings, under Pages, set the source to GitHub Actions. Each push to `main` publishes the site.

Only signed-in people whose email is in `members` can see or change anything.

## Where things are

- `src/lib/units.ts`: scaling, kitchen fractions, and conversion to tsp, TBSP, cups, g and kg
- `src/lib/search.ts`: search and ingredient ranking
- `src/lib/supabaseStore.ts`: everything that talks to Supabase
- `supabase/functions/extract-recipe`: turns photos, web pages and text into a recipe, and reads or estimates nutrition
- `src/lib/nutrition.ts`: nutrition per portion. Estimates come from Gemini per ingredient and are added up in the function
- `.github/workflows/keep-awake.yml`: a daily request so that the free database isn't paused

Run `npm test` for the tests and `npm run build` for a production build.
