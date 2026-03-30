/**
 * Job URL Slug Utilities
 * Converts job titles to URL-friendly slugs and vice versa
 * 
 * Format: {jobId}-{slug}
 * Example: 60-ai-engineer
 */

/**
 * Convert job title to URL-friendly slug
 */
export function titleToSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '') // Remove special characters
    .replace(/\s+/g, '-') // Replace spaces with hyphens
    .replace(/-+/g, '-') // Replace multiple hyphens with single
    .replace(/^-|-$/g, ''); // Remove leading/trailing hyphens
}

/**
 * Create full job slug with ID and title
 */
export function createJobSlug(jobId: number | string, title: string): string {
  const slug = titleToSlug(title);
  return `${jobId}-${slug}`;
}

/**
 * Extract job ID from slug
 * Handles both old format (just ID) and new format (ID-slug)
 */
export function extractJobIdFromSlug(slug: string): string {
  // If it's just a number, return it
  if (/^\d+$/.test(slug)) {
    return slug;
  }
  
  // Extract ID from "60-ai-engineer" format
  const match = slug.match(/^(\d+)-/);
  return match ? match[1] : slug;
}

/**
 * Create job URL path
 */
export function createJobUrl(jobId: number | string, title: string): string {
  return `/careers/job/${createJobSlug(jobId, title)}`;
}
