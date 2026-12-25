from PIL import Image, ImageDraw
import json, math, pathlib
root = pathlib.Path(__file__).resolve().parents[1]
assets = root / 'assets' / 'kling'
index = json.loads((assets / 'index.json').read_text())
for action, sheet in index['sheets']['chalk-sailor'].items():
    image = Image.open(assets / sheet['file'])
    n = len(sheet['rects'])
    cols = 7 if n%7 == 0 else 6
    result = Image.new('RGB',(cols*184, math.ceil(n/cols)*180),'#e1dee8')
    for i,(x,y,w,h,l,r) in enumerate(sheet['rects']):
        sprite = image.crop((x,y,x+w,y+h))
        xmax = sprite.crop((0,85,w,196)).getbbox()[2]
        face = sprite.crop((xmax-165,55,xmax+15,231))
        ox,oy = i%cols*184,i//cols*180
        result.paste(face,(ox,oy),face)
        ImageDraw.Draw(result).text((ox+4,oy+3),f'{i+1:02d}',fill='white')
    result.save(root / 'qa' / f'expression-{action}-kling.png')
# Make a compact matched-phase proof when the vector renderer has also run.
qa = root / 'qa'
if all((qa / f'expression-{a}.png').exists() for a in index['actions']):
    proof = Image.new('RGB', (1120, 4*372+10), '#f5f3f1')
    draw = ImageDraw.Draw(proof)
    for row, (action,frames) in enumerate({
        'idle': [1,14,15,16,17,26],
        'walk': [1,4,7,10,13,16],
        'run': [1,4,7,10,13,16],
        'jump': [1,3,6,12,19,28]
    }.items()):
        y0 = row*372+10
        for col,frame in enumerate(frames):
            x0 = 10+col*184
            for offset, suffix, label in [(0, '-kling', 'Kling'), (182, '', 'Astra')]:
                image = Image.open(qa / f'expression-{action}{suffix}.png')
                i = frame-1
                if suffix and action=='idle':
                    i = int(i*21/48)
                cols = image.width//184
                x,y = i%cols*184,i//cols*180
                proof.paste(image.crop((x,y,x+180,y+156)),(x0,y0+offset+17))
                draw.text((x0,y0+offset), f'{label}   {action}   {i+1:02d}',fill='#231916')
    proof.save(qa/'expression-pairs.png')
