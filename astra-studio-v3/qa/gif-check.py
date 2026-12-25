from PIL import Image
for action,count in [('idle',48),('jump',28),('walk',18),('run',18)]:
    im = Image.open('qa/gif-'+action+'.gif')
    assert im.n_frames == count and im.info['loop'] == 0 and im.size == (384,576)
    duration=0
    for i in range(count):
        im.seek(i)
        duration += im.info['duration']
        assert abs(duration-1000*(i+1)/24) <= 5.01
        assert im.disposal_method == 1 and im.tile[0][1] == (0,0,384,576)
        assert im.convert('RGB').getpixel((0,0)) == (251,249,244)
    print(action,count,duration)
