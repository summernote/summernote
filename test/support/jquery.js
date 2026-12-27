/**
 * The version of jQuery that the tests run with: `JQUERY=4 pnpm test` takes
 * jQuery 4, and jQuery 3 is the default. Both test runners read this file.
 */
export const major = process.env.JQUERY || '3';

if (!['3', '4'].includes(major)) {
  throw new Error(`JQUERY must be 3 or 4, not "${major}"`);
}

/** The package to load, see `devDependencies`. */
export const jqueryPackage = major === '4' ? 'jquery4' : 'jquery';

/** Bootstrap 3 and 4 refuse jQuery 4, so these styles cannot support it. */
export const unsupportedStyles = major === '4' ? ['bs3', 'bs4'] : [];
