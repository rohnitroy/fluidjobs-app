const { google } = require('googleapis');
const googleOAuthService = require('./googleOAuthService');

class CalendarService {
  /**
   * Create a calendar event with Google Meet link
   * @param {number} userId - User ID (event creator)
   * @param {Object} eventData - Event details
   * @returns {Promise<{success: boolean, eventId?: string, meetLink?: string, error?: string}>}
   */
  async createEvent(userId, eventData) {
    try {
      const {
        summary,
        description,
        startDateTime,
        endDateTime,
        attendees, // Array of email addresses
        location,
        sendNotifications = true
      } = eventData;

      // Get authenticated Calendar client
      const authClient = await googleOAuthService.getAuthenticatedClient(userId);
      
      if (!authClient) {
        throw new Error('No Google account connected. Please connect your Google account in settings.');
      }

      const calendar = google.calendar({ version: 'v3', auth: authClient.client });

      // Build event object
      const event = {
        summary,
        description,
        start: {
          dateTime: startDateTime,
          timeZone: 'Asia/Kolkata' // Indian Standard Time
        },
        end: {
          dateTime: endDateTime,
          timeZone: 'Asia/Kolkata'
        },
        attendees: attendees.map(email => ({ email })),
        conferenceData: {
          createRequest: {
            requestId: `meet-${Date.now()}`,
            conferenceSolutionKey: {
              type: 'hangoutsMeet'
            }
          }
        },
        reminders: {
          useDefault: false,
          overrides: [
            { method: 'email', minutes: 24 * 60 }, // 1 day before
            { method: 'popup', minutes: 30 } // 30 minutes before
          ]
        },
        guestsCanModify: false,
        guestsCanInviteOthers: false,
        guestsCanSeeOtherGuests: true
      };

      if (location) {
        event.location = location;
      }

      // Create event
      const response = await calendar.events.insert({
        calendarId: 'primary',
        conferenceDataVersion: 1, // Required for Google Meet
        sendUpdates: sendNotifications ? 'all' : 'none',
        requestBody: event
      });

      const createdEvent = response.data;
      const meetLink = createdEvent.conferenceData?.entryPoints?.find(
        ep => ep.entryPointType === 'video'
      )?.uri;

      console.log(`✅ Calendar event created successfully (Event ID: ${createdEvent.id})`);
      if (meetLink) {
        console.log(`🎥 Google Meet link: ${meetLink}`);
      }

      return {
        success: true,
        eventId: createdEvent.id,
        meetLink: meetLink || null,
        htmlLink: createdEvent.htmlLink
      };

    } catch (error) {
      console.error('❌ Error creating calendar event:', error);
      return {
        success: false,
        error: error.message || 'Failed to create calendar event'
      };
    }
  }

  /**
   * Update an existing calendar event
   * @param {number} userId - User ID
   * @param {string} eventId - Event ID to update
   * @param {Object} updates - Updated event data
   * @returns {Promise<{success: boolean, error?: string}>}
   */
  async updateEvent(userId, eventId, updates) {
    try {
      const authClient = await googleOAuthService.getAuthenticatedClient(userId);
      
      if (!authClient) {
        throw new Error('No Google account connected');
      }

      const calendar = google.calendar({ version: 'v3', auth: authClient.client });

      // Get existing event
      const existingEvent = await calendar.events.get({
        calendarId: 'primary',
        eventId
      });

      // Merge updates
      const updatedEvent = {
        ...existingEvent.data,
        ...updates
      };

      // Update event
      await calendar.events.update({
        calendarId: 'primary',
        eventId,
        sendUpdates: 'all',
        requestBody: updatedEvent
      });

      console.log(`✅ Calendar event updated successfully (Event ID: ${eventId})`);

      return { success: true };

    } catch (error) {
      console.error('❌ Error updating calendar event:', error);
      return {
        success: false,
        error: error.message || 'Failed to update calendar event'
      };
    }
  }

  /**
   * Cancel/delete a calendar event
   * @param {number} userId - User ID
   * @param {string} eventId - Event ID to cancel
   * @param {boolean} sendNotifications - Send cancellation emails
   * @returns {Promise<{success: boolean, error?: string}>}
   */
  async cancelEvent(userId, eventId, sendNotifications = true) {
    try {
      const authClient = await googleOAuthService.getAuthenticatedClient(userId);
      
      if (!authClient) {
        throw new Error('No Google account connected');
      }

      const calendar = google.calendar({ version: 'v3', auth: authClient.client });

      // Delete event
      await calendar.events.delete({
        calendarId: 'primary',
        eventId,
        sendUpdates: sendNotifications ? 'all' : 'none'
      });

      console.log(`✅ Calendar event cancelled successfully (Event ID: ${eventId})`);

      return { success: true };

    } catch (error) {
      console.error('❌ Error cancelling calendar event:', error);
      return {
        success: false,
        error: error.message || 'Failed to cancel calendar event'
      };
    }
  }

  /**
   * Get calendar events for a date range
   * @param {number} userId - User ID
   * @param {Date} startDate - Start date
   * @param {Date} endDate - End date
   * @returns {Promise<{success: boolean, events?: Array, error?: string}>}
   */
  async getEvents(userId, startDate, endDate) {
    try {
      const authClient = await googleOAuthService.getAuthenticatedClient(userId);
      
      if (!authClient) {
        throw new Error('No Google account connected');
      }

      const calendar = google.calendar({ version: 'v3', auth: authClient.client });

      const response = await calendar.events.list({
        calendarId: 'primary',
        timeMin: startDate.toISOString(),
        timeMax: endDate.toISOString(),
        singleEvents: true,
        orderBy: 'startTime'
      });

      return {
        success: true,
        events: response.data.items || []
      };

    } catch (error) {
      console.error('❌ Error fetching calendar events:', error);
      return {
        success: false,
        error: error.message || 'Failed to fetch calendar events'
      };
    }
  }

  /**
   * Check if a time slot is available
   * @param {number} userId - User ID
   * @param {Date} startDateTime - Start time
   * @param {Date} endDateTime - End time
   * @returns {Promise<{available: boolean, conflictingEvents?: Array}>}
   */
  async checkAvailability(userId, startDateTime, endDateTime) {
    try {
      const authClient = await googleOAuthService.getAuthenticatedClient(userId);
      
      if (!authClient) {
        return { available: true }; // If not connected, assume available
      }

      const calendar = google.calendar({ version: 'v3', auth: authClient.client });

      // Check for conflicting events
      const response = await calendar.events.list({
        calendarId: 'primary',
        timeMin: startDateTime.toISOString(),
        timeMax: endDateTime.toISOString(),
        singleEvents: true
      });

      const conflictingEvents = response.data.items || [];

      return {
        available: conflictingEvents.length === 0,
        conflictingEvents: conflictingEvents.map(event => ({
          id: event.id,
          summary: event.summary,
          start: event.start.dateTime || event.start.date,
          end: event.end.dateTime || event.end.date
        }))
      };

    } catch (error) {
      console.error('❌ Error checking availability:', error);
      return { available: true }; // Assume available on error
    }
  }
}

module.exports = new CalendarService();
