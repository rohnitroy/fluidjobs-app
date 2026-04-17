content = open('FluidJobs.ai/src/components/interview/InterviewScheduler.tsx.bak', 'r', encoding='utf-8').read() if __import__('os').path.exists('FluidJobs.ai/src/components/interview/InterviewScheduler.tsx.bak') else None
print("bak exists:", content is not None)
