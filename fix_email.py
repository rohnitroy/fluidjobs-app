with open('backend/utils/emailTemplates.js', 'r', encoding='utf-8') as f:
    content = f.read()

count = content.count('hr@fluid.live')
print(f'Found {count} occurrences of hr@fluid.live')
content = content.replace('hr@fluid.live', 'hrteam@fluid.live')

with open('backend/utils/emailTemplates.js', 'w', encoding='utf-8') as f:
    f.write(content)
print('Done')
