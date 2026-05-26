/**
 * Centralized Location Service
 * Handles all location-related operations with caching and fallback
 */

const API_BASE_URL = (process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000') + '/api';

interface LocationCache {
  locations: string[];
  timestamp: number;
}

class LocationService {
  private cache: LocationCache | null = null;
  private cacheExpiry = 1000 * 60 * 60; // 1 hour
  private searchCache: Map<string, string[]> = new Map();

  /**
   * Get all available locations
   * Fetches from API with caching
   */
  async getAllLocations(): Promise<string[]> {
    // Check cache
    if (this.cache && Date.now() - this.cache.timestamp < this.cacheExpiry) {
      return this.cache.locations;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/suggestions/locations`);
      if (response.ok) {
        const data = await response.json();
        const locations = Array.isArray(data) ? data : [];
        
        // Update cache
        this.cache = {
          locations,
          timestamp: Date.now()
        };
        
        return locations;
      }
    } catch (error) {
      console.warn('[LocationService] Failed to fetch locations from API:', error);
    }

    // Return empty array if API fails (no hardcoded fallback)
    return [];
  }

  /**
   * Search locations by query
   * Uses API with local caching
   */
  async searchLocations(query: string): Promise<string[]> {
    if (!query || query.length < 1) {
      return [];
    }

    const cacheKey = query.toLowerCase();
    
    // Check search cache
    if (this.searchCache.has(cacheKey)) {
      return this.searchCache.get(cacheKey) || [];
    }

    try {
      const response = await fetch(`${API_BASE_URL}/suggestions/locations?q=${encodeURIComponent(query)}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json'
        }
      });

      if (response.ok) {
        const data = await response.json();
        const locations = Array.isArray(data) ? data : [];

        // Cache the result
        this.searchCache.set(cacheKey, locations);
        
        return locations;
      }
    } catch (error) {
      console.warn('[LocationService] Failed to search locations:', error);
    }

    return [];
  }

  /**
   * Get locations with pagination
   */
  async getLocationsPaginated(page: number = 1, limit: number = 20): Promise<{
    locations: string[];
    total: number;
    page: number;
    limit: number;
  }> {
    const allLocations = await this.getAllLocations();
    const total = allLocations.length;
    const start = (page - 1) * limit;
    const end = start + limit;
    
    return {
      locations: allLocations.slice(start, end),
      total,
      page,
      limit
    };
  }

  /**
   * Validate if a location exists
   */
  async isValidLocation(location: string): Promise<boolean> {
    if (!location || !location.trim()) {
      return false;
    }

    const allLocations = await this.getAllLocations();
    return allLocations.some(loc => 
      loc.toLowerCase() === location.toLowerCase()
    );
  }

  /**
   * Validate multiple locations
   */
  async validateLocations(locations: string[]): Promise<{
    valid: string[];
    invalid: string[];
  }> {
    const allLocations = await this.getAllLocations();
    const allLocationsLower = allLocations.map(l => l.toLowerCase());

    const valid: string[] = [];
    const invalid: string[] = [];

    for (const location of locations) {
      if (allLocationsLower.includes(location.toLowerCase())) {
        valid.push(location);
      } else {
        invalid.push(location);
      }
    }

    return { valid, invalid };
  }

  /**
   * Clear cache (useful for testing or manual refresh)
   */
  clearCache(): void {
    this.cache = null;
    this.searchCache.clear();
  }

  /**
   * Normalize location format
   * Ensures consistent format across the app
   */
  normalizeLocation(location: string): string {
    if (!location) return '';
    
    // Trim whitespace
    let normalized = location.trim();
    
    // Remove extra spaces
    normalized = normalized.replace(/\s+/g, ' ');
    
    // Capitalize first letter of each word
    normalized = normalized
      .split(',')
      .map(part => 
        part.trim()
          .split(' ')
          .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
          .join(' ')
      )
      .join(', ');
    
    return normalized;
  }

  /**
   * Format locations for display
   */
  formatLocationsForDisplay(locations: string[]): string {
    if (!locations || locations.length === 0) {
      return 'Not Specified';
    }

    if (locations.length === 1) {
      return locations[0];
    }

    if (locations.length === 2) {
      return `${locations[0]} & ${locations[1]}`;
    }

    return `${locations.slice(0, -1).join(', ')} & ${locations[locations.length - 1]}`;
  }

  /**
   * Parse location string (handles various formats)
   */
  parseLocation(locationString: string): string[] {
    if (!locationString) return [];

    // Handle array-like strings: "[\"Mumbai\", \"Delhi\"]"
    if (locationString.startsWith('[')) {
      try {
        const parsed = JSON.parse(locationString);
        return Array.isArray(parsed) ? parsed : [locationString];
      } catch {
        // Fall through to other parsing methods
      }
    }

    // Handle comma-separated: "Mumbai, Delhi"
    if (locationString.includes(',')) {
      return locationString
        .split(',')
        .map(loc => loc.trim())
        .filter(loc => loc.length > 0);
    }

    // Single location
    return [locationString.trim()];
  }
}

// Export singleton instance
export const locationService = new LocationService();

// Export class for testing
export default LocationService;
