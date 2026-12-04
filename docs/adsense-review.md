# AdSense content and experience review — 4 December 2026

This is a bounded engineering review, not an AdSense approval or a certification of compliance. The rejection does not identify an exact failing URL or disclose Google's assessment. Do not mark the issues fixed solely because this PR merges.

## Evidence from the deployed site

HTTP checks against https://psdevtool.online returned 200 for the homepage, all 19 non-resume tool pages, About, Contact, Privacy, Terms, robots.txt, sitemap.xml and ads.txt (27 URLs). Existing tool documents already contained the worked examples in their initial HTML. The information pages did not include the AdSense loader. The live desktop browser check was blocked by this environment's Chromium certificate trust error; this does not establish a public TLS problem. Local production-build browser checks are separate from live-site checks.

The existing implementation already provides 20 tools, readable static guides, public source, operator contact details and privacy disclosures. Those are useful foundations, but their presence does not by itself establish sufficient original value or genuine user interest.

## Concrete improvements in this change

- Add `/guides/`, linking all 20 tools to their actual examples. Keep it free of the ad loader, like the other information pages.
- Make the workspace help dialog open the on-page guide instead of sending readers to a general GitHub README. Preserve the current query and editor input, avoid restoring focus to the toolbar during guide navigation, and restore tool-guide fragments after the prerendered shell is replaced by React.
- Add detailed, tool-specific workflows for nested JSON response bodies, Pacific/India timezone conversion and browser API/CORS failures. Include sample inputs, expected interpretations, failure cases, limitations and primary technical references.
- Provide a synthetic nested-response example that opens directly in JSON Studio. It uses the actual decoder, and a regression check compares its result with the published example. An unknown example name leaves the editor blank; no arbitrary query input is executed.
- Verify the published timezone examples against the converter's own conversion functions, including daylight-saving gaps and repeated times.
- Reduce the non-JavaScript placeholder from a full viewport to a compact shell so the actual guide is easier to reach. Keep the JavaScript workspace at its existing size.

These changes add practical utility and discoverability. They do not manufacture a traffic history, claim originality scores, promise approval or create large numbers of near-identical keyword pages. Keep improving guides from real questions and reproducible tool issues.

## Owner checks before another review

1. Merge and deploy, then open the actual production guide index and three enhanced tool pages on desktop and mobile. Test an example, copying, navigation and a representative result. Confirm that Search Console's live URL inspection can fetch the deployed content; indexing is separate from AdSense approval.
2. Review AdSense's Sites and Policy center for the exact current status and any additional issues. This review did not inspect the account, Search Console or analytics, so it cannot confirm traffic, engagement, ad settings or account restrictions.
3. In Privacy & messaging, check the applicable Google-certified CMP/TCF setup for EEA, UK and Swiss visitors. A written privacy policy or a home-made cookie checkbox is not a substitute for Google's applicable consent requirements. Account-managed messages cannot be verified from this repository alone.
4. The manual banner's `AD_SLOT_ID` is still empty. The publisher loader does not create a configured manual placement. Review Auto ads in the account; if ads must stay in the dedicated placement, disable unwanted automatic/overlay formats and configure a real display unit. Test placement away from edit, navigation, copy and download controls. Never click your own ads to test them.
5. Review privacy disclosures against the actual analytics, advertising and external-service settings. Do not infer complete compliance from a passing build.
6. Request review after the meaningful changes are live and checked. Google's guidance does not promise approval based on a particular word count, page count, waiting period or number of visits. Do not buy visits or incentivize ad clicks.

## Sources checked

- [AdSense content and user experience](https://support.google.com/adsense/answer/10015918)
- [Google Publisher Policies](https://support.google.com/adsense/answer/10502938)
- [Google Search spam policies](https://developers.google.com/search/docs/essentials/spam-policies)
- [Google CMP requirements for publishers](https://support.google.com/adsense/answer/13554116?hl=en)

## Validation

Run `npm run build`, `npm run test:content`, `npm run test:seo`, `npm run test:timezones` and `npm run test:structured`. The content checks verify that detailed text and references survive prerendering and that the guide index links to the existing tools. Timezone checks assert the actual dates/offsets in the public workflow. Browser checks should use the production build, including a mobile viewport and JavaScript disabled. No test proves Google will accept the site.
