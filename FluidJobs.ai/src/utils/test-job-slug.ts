/**
 * Test script for job slug utilities
 * Run with: npx ts-node src/utils/test-job-slug.ts
 */

import { titleToSlug, createJobSlug, extractJobIdFromSlug, createJobUrl } from './jobSlugUtils';

console.log('🧪 Testing Job Slug Utilities\n');

console.log('📝 Testing Title to Slug Conversion:');
const testTitles = [
  'AI Engineer',
  'Senior Software Engineer',
  'Product Manager - Growth',
  'Full Stack Developer (React/Node)',
  'Data Analyst & Scientist',
  'HR Manager',
];

testTitles.forEach(title => {
  const slug = titleToSlug(title);
  console.log(`  "${title}" → "${slug}"`);
});

console.log('\n🔗 Testing Full Job Slug Creation:');
const testJobs = [
  { id: 60, title: 'AI Engineer' },
  { id: 42, title: 'Senior Software Engineer' },
  { id: 123, title: 'Product Manager - Growth' },
];

testJobs.forEach(job => {
  const slug = createJobSlug(job.id, job.title);
  console.log(`  Job ${job.id}: "${job.title}" → "${slug}"`);
});

console.log('\n🔍 Testing Job ID Extraction from Slug:');
const testSlugs = [
  '60-ai-engineer',
  '42-senior-software-engineer',
  '123-product-manager-growth',
  '60', // Old format (just ID)
  '999',
];

testSlugs.forEach(slug => {
  const id = extractJobIdFromSlug(slug);
  console.log(`  "${slug}" → ID: ${id}`);
});

console.log('\n🌐 Testing Full URL Creation:');
testJobs.forEach(job => {
  const url = createJobUrl(job.id, job.title);
  console.log(`  Job ${job.id}: "${job.title}" → "${url}"`);
});

console.log('\n✅ All tests completed!');
