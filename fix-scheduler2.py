content = open('FluidJobs.ai/src/components/interview/InterviewScheduler.tsx', 'r', encoding='utf-8').read()

# 1. Add bookedSlots state after checkingSlot state
old1 = "  const [checkingSlot, setCheckingSlot] = useState(false);"
new1 = """  const [checkingSlot, setCheckingSlot] = useState(false);
  const [bookedSlots, setBookedSlots] = useState<Set<string>>(new Set());"""
content = content.replace(old1, new1, 1)

# 2. Add fetchBookedSlots function after fetchInterviewers
old2 = """  const checkSlotAvailability = async () => {"""
new2 = """  const fetchBookedSlots = async (date: string, interviewerEmail: string) => {
    if (!date || !interviewerEmail) { setBookedSlots(new Set()); return; }
    try {
      const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token') || localStorage.getItem('token');
      const dayStart = new Date(date + 'T00:00:00').toISOString();
      const dayEnd = new Date(date + 'T23:59:59').toISOString();
      const res = await fetch(`${BACKEND_URL}/api/interviews/booked-slots?interviewerEmail=${encodeURIComponent(interviewerEmail)}&date=${date}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (res.ok) {
        const d = await res.json();
        const slots = new Set<string>((d.slots || []).map((s: string) => {
          const dt = new Date(s);
          return `${dt.getHours()}:${dt.getMinutes().toString().padStart(2,'0')}`;
        }));
        setBookedSlots(slots);
      }
    } catch { setBookedSlots(new Set()); }
  };

  const checkSlotAvailability = async () => {"""
content = content.replace(old2, new2, 1)

# 3. Trigger fetchBookedSlots when date or interviewer changes
old3 = """  // Check slot availability when date/time/interviewer changes
  useEffect(() => {
    if (form.date && form.time && form.interviewerEmail) checkSlotAvailability();
  }, [form.date, form.time, form.duration, form.interviewerEmail]);"""
new3 = """  // Check slot availability when date/time/interviewer changes
  useEffect(() => {
    if (form.date && form.time && form.interviewerEmail) checkSlotAvailability();
  }, [form.date, form.time, form.duration, form.interviewerEmail]);

  // Fetch all booked slots for the day when date or interviewer changes
  useEffect(() => {
    if (form.date && form.interviewerEmail) fetchBookedSlots(form.date, form.interviewerEmail);
    else setBookedSlots(new Set());
  }, [form.date, form.interviewerEmail]);"""
content = content.replace(old3, new3, 1)

# 4. Update timeOptions to include availability sub label
old4 = """  const timeOptions: DropdownOption[] = [];
  for (let h = 8; h <= 20; h++) {
    for (const m of [0, 30]) {
      if (h === 20 && m > 0) break;
      const period = h >= 12 ? 'PM' : 'AM';
      const dh = h > 12 ? h - 12 : h === 0 ? 12 : h;
      timeOptions.push({ value: `${h}:${m.toString().padStart(2,'0')}`, label: `${dh}:${m.toString().padStart(2,'0')} ${period}` });
    }
  }"""
new4 = """  const timeOptions: DropdownOption[] = [];
  for (let h = 8; h <= 20; h++) {
    for (const m of [0, 30]) {
      if (h === 20 && m > 0) break;
      const period = h >= 12 ? 'PM' : 'AM';
      const dh = h > 12 ? h - 12 : h === 0 ? 12 : h;
      const slotKey = `${h}:${m.toString().padStart(2,'0')}`;
      const isBooked = bookedSlots.has(slotKey);
      timeOptions.push({
        value: slotKey,
        label: `${dh}:${m.toString().padStart(2,'0')} ${period}`,
        sub: (form.date && form.interviewerEmail) ? (isBooked ? '🔴 Booked' : '🟢 Available') : undefined
      });
    }
  }"""
content = content.replace(old4, new4, 1)

open('FluidJobs.ai/src/components/interview/InterviewScheduler.tsx', 'w', encoding='utf-8').write(content)
print('Done, lines:', len(content.splitlines()))
