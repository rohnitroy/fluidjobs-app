with open('FluidJobs.ai/src/components/interview/InterviewScheduler.tsx', 'r', encoding='utf-8') as f:
    content = f.read()

# Replace Meet icon
old1 = 'const GoogleMeetIcon = () => (\n  <img src="https://fonts.gstatic.com/s/i/productlogos/meet_2020q4/v6/web-512dp/logo_meet_2020q4_color_2x_web_512dp.png"\n    alt="Google Meet" className="w-4 h-4 object-contain" />\n);'
new1 = '''const GoogleMeetIcon = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 flex-shrink-0" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M22 7.5L17 12l5 4.5V7.5z" fill="#00832D"/>
    <path d="M2 8.5C2 7.4 2.9 6.5 4 6.5h9v11H4c-1.1 0-2-.9-2-2v-7z" fill="#0066DA"/>
    <path d="M13 6.5h4l5 5-5 5h-4V6.5z" fill="#E94235"/>
    <path d="M2 12.5h11v5.5H4c-1.1 0-2-.9-2-2v-3.5z" fill="#2684FC"/>
    <path d="M13 6.5v5.5H2V8.5c0-1.1.9-2 2-2h9z" fill="#00AC47"/>
    <path d="M13 12h4l1 1-1 1h-4v-2z" fill="#FFBA00"/>
  </svg>
);'''

# Replace Calendar icon
old2 = 'const GoogleCalendarIcon = () => (\n  <img src="https://fonts.gstatic.com/s/i/productlogos/calendar_2020q4/v14/web-512dp/logo_calendar_2020q4_color_2x_web_512dp.png"\n    alt="Google Calendar" className="w-4 h-4 object-contain" />\n);'
new2 = '''const GoogleCalendarIcon = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 flex-shrink-0" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="3" y="4" width="18" height="17" rx="2" fill="#fff" stroke="#E5E7EB"/>
    <rect x="3" y="4" width="18" height="5" rx="2" fill="#4285F4"/>
    <rect x="3" y="7" width="18" height="2" fill="#4285F4"/>
    <path d="M8 3v3M16 3v3" stroke="#4285F4" strokeWidth="1.5" strokeLinecap="round"/>
    <rect x="7" y="13" width="4" height="4" rx="0.5" fill="#EA4335"/>
    <path d="M13 14h3M13 17h3" stroke="#5F6368" strokeWidth="1" strokeLinecap="round"/>
  </svg>
);'''

if old1 in content:
    content = content.replace(old1, new1, 1)
    print('Meet icon: REPLACED')
else:
    print('Meet icon: NOT FOUND - trying partial match')
    idx = content.find('fonts.gstatic.com/s/i/productlogos/meet')
    if idx >= 0:
        print('Found at char', idx, ':', repr(content[idx-50:idx+100]))

if old2 in content:
    content = content.replace(old2, new2, 1)
    print('Calendar icon: REPLACED')
else:
    print('Calendar icon: NOT FOUND')
    idx = content.find('fonts.gstatic.com/s/i/productlogos/calendar')
    if idx >= 0:
        print('Found at char', idx, ':', repr(content[idx-50:idx+100]))

with open('FluidJobs.ai/src/components/interview/InterviewScheduler.tsx', 'w', encoding='utf-8') as f:
    f.write(content)
print('Done')
