/**
 * Candidate ID Generator
 * Format: FLC-YY-JC-NNNN
 * 
 * FLC = FluidLive Candidate
 * YY = Year (last 2 digits)
 * JC = Job Code (2-letter initials from job title)
 * NNNN = Sequential number (4 digits, padded with zeros)
 * 
 * Examples:
 * - FLC-26-SE-0001 (Senior Engineer, 2026, #1)
 * - FLC-26-PM-0042 (Product Manager, 2026, #42)
 * - FLC-27-DA-0123 (Data Analyst, 2027, #123)
 */

const pool = require('../config/database');

/**
 * Extract 2-letter job code from job title
 * Takes first letter of first two significant words
 */
function extractJobCode(jobTitle) {
  if (!jobTitle) return 'GN'; // GN = General (fallback)
  
  // Remove common words and split
  const stopWords = ['the', 'a', 'an', 'and', 'or', 'for', 'in', 'at', 'to', 'of'];
  const words = jobTitle
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '') // Remove special chars
    .split(/\s+/)
    .filter(w => w.length > 0 && !stopWords.includes(w));
  
  if (words.length === 0) return 'GN';
  
  // Take first letter of first two words
  const firstLetter = words[0][0].toUpperCase();
  const secondLetter = words.length > 1 ? words[1][0].toUpperCase() : words[0][1]?.toUpperCase() || 'X';
  
  return firstLetter + secondLetter;
}

/**
 * Get the next sequential number for a given year and job code
 */
async function getNextSequentialNumber(year, jobCode) {
  try {
    // Find the highest existing sequence number for this year and job code
    const result = await pool.query(
      `SELECT candidate_id 
       FROM candidates 
       WHERE candidate_id LIKE $1 
       ORDER BY candidate_id DESC 
       LIMIT 1`,
      [`FLC-${year}-${jobCode}-%`]
    );
    
    if (result.rows.length === 0) {
      return 1; // First candidate for this year/job combo
    }
    
    // Extract the sequence number from the last ID
    const lastId = result.rows[0].candidate_id;
    const parts = lastId.split('-');
    const lastSeq = parseInt(parts[3]) || 0;
    
    return lastSeq + 1;
  } catch (error) {
    console.error('[candidateIdGenerator] Error getting next sequence:', error);
    // Fallback to timestamp-based to avoid collisions
    return Math.floor(Date.now() / 1000) % 10000;
  }
}

/**
 * Generate a new candidate ID
 * @param {string} jobTitle - The job title (optional, defaults to 'General')
 * @returns {Promise<string>} - The generated candidate ID
 */
async function generateCandidateId(jobTitle = null) {
  const year = new Date().getFullYear().toString().slice(-2); // Last 2 digits of year
  const jobCode = extractJobCode(jobTitle);
  const sequence = await getNextSequentialNumber(year, jobCode);
  const paddedSequence = sequence.toString().padStart(4, '0');
  
  return `FLC-${year}-${jobCode}-${paddedSequence}`;
}

/**
 * Generate a candidate ID for bulk import (uses timestamp to avoid collisions)
 * @param {string} jobTitle - The job title (optional)
 * @returns {string} - The generated candidate ID
 */
function generateBulkImportCandidateId(jobTitle = null) {
  const year = new Date().getFullYear().toString().slice(-2);
  const jobCode = extractJobCode(jobTitle);
  // Use timestamp + random for bulk imports to avoid async issues
  const sequence = (Date.now() % 10000).toString().padStart(4, '0');
  const random = Math.floor(Math.random() * 100).toString().padStart(2, '0');
  
  return `FLC-${year}-${jobCode}-${sequence}${random}`;
}

module.exports = {
  generateCandidateId,
  generateBulkImportCandidateId,
  extractJobCode
};
