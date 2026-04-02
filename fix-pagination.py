with open('FluidJobs.ai/src/components/new-dashboard/CandidateTracker.tsx', 'r', encoding='utf-8') as f:
    content = f.read()

# Find the pagination block
pagination_start = '      {/* Results Summary and Pagination Controls */}'
pagination_end_marker = '      </div>\n\n      {/* Claim toast */'

# Find where pagination starts and ends
p_start = content.find(pagination_start)
p_end = content.find(pagination_end_marker)

if p_start == -1 or p_end == -1:
    print(f"ERROR: pagination_start found: {p_start != -1}, pagination_end found: {p_end != -1}")
else:
    # Extract the pagination block (including the closing </div>)
    pagination_block = content[p_start:p_end + len('      </div>')]
    print(f"Pagination block length: {len(pagination_block)}")
    print(f"First 100 chars: {pagination_block[:100]}")
    
    # Remove pagination from current position
    content_without_pagination = content[:p_start] + content[p_end + len('      </div>\n\n'):]
    
    # Find where to insert it — after the table closing div
    # The table ends with: </div>\n      </div>\n\n      {/* Portal-rendered
    insert_marker = '      {/* Portal-rendered actions dropdown'
    insert_pos = content_without_pagination.find(insert_marker)
    
    if insert_pos == -1:
        print("ERROR: insert marker not found")
    else:
        # Insert pagination before the portal dropdown
        new_content = (
            content_without_pagination[:insert_pos] +
            pagination_block + '\n\n      ' +
            content_without_pagination[insert_pos:]
        )
        
        with open('FluidJobs.ai/src/components/new-dashboard/CandidateTracker.tsx', 'w', encoding='utf-8') as f:
            f.write(new_content)
        print("Done! Pagination moved to bottom.")
