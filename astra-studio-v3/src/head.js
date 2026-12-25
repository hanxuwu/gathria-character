// Profile portrait. All paths use neck-local design coordinates.
const shapes = new Map()
function path(d) {
  if (d instanceof Path2D) return d
  if (!shapes.has(d)) shapes.set(d, new Path2D(d))
  return shapes.get(d)
}

function smooth(a,b,t) {
  const u = Math.max(0, Math.min(1,(t-a)/(b-a)))
  return u*u*(3-2*u)
}

// One normalized clip. The gaze leads the head, and the lids respond to
// compression independently of the brief complete closure on anticipation.
export function expressionAt(action,t) {
  const rest = {blink:0, squint:0, smile:0, brow:0, tilt:0, gazeX:0, gazeY:0}
  if (action === 'jump') {
    const f = t*28
    if (f <= 0 || f >= 27) return rest
    const pulse = (a,b,c,d) => smooth(a,b,f)*(1-smooth(c,d,f))
    const gather = pulse(0,1.85,4.15,6.6)
    const fly = pulse(4,8,11,16)
    const land = pulse(14.5,18.5,19,24.5)
    return {
      // Hold the crease through compression. On the first push the
      // iris is just visible, then the gaze clears before takeoff.
      blink:pulse(0,1.50,3.44,5.60),
      squint:.16*pulse(13.65,18.1,18.6,21.8) + .116*pulse(13.65,18.1,19.3,25.8),
      smile:.52*gather + .95*pulse(4,9,12,18) + .62*pulse(16,20,21,27),
      brow:-2.4*gather + 2.5*fly - 1.6*land,
      tilt:.075*gather - .038*fly + .054*land,
      // Look for the landing before the head tilts down. Return to the
      // horizon slightly before the brows come out of the compression.
      gazeX:.45*gather + .9*fly - .65*land,
      gazeY:1.6*gather - 1.8*pulse(3.8,6.6,9,12) + 2.7*pulse(10,15,16.5,21)
    }
  }
  const u = t - Math.floor(t)
  const wave = p => Math.cos(2*Math.PI*p)
  if (action === 'walk' || action === 'run') {
    const run = action === 'run'
    const compression = .5+.5*wave(2*(u-(run ? .025 : .115)))
    return {
      ...rest,
      squint:run ? .044+.063*compression : .033*compression,
      smile:(run ? .35 : .18) + .09*wave(u-.18) - .11*compression,
      brow:(run ? -.25 : .65) - (run ? 1.4 : .82)*compression,
      tilt:run ? .066+.026*compression : .012,
      gazeX:run ? 1.15 : .5,
      gazeY:(run ? -.2 : .25) - (run ? .93 : .59)*compression
    }
  }
  if (u === 0) return rest
  const breath = Math.sin(2*Math.PI*u)
  const glance = smooth(.27,.34,u)*(1-smooth(.62,.73,u))
  return {
    ...rest,
    blink:smooth(12.25,14,48*u)*(1-smooth(14,16.85,48*u)),
    smile:.18*glance - .085*breath,
    brow:.8*glance - .55*breath,
    gazeX:.86*glance,
    gazeY:-.97*glance - .53*breath
  }
}

export function drawHead(ctx, {
  blink = 0, squint = 0, smile = 0, brow = 0, tilt = 0,
  gazeX = 0, gazeY = 0, bounce = 0, time = 0
} = {}) {
  ctx.save()
  ctx.lineCap = ctx.lineJoin = 'round'
  const ink = '#431a19', skinInk = '#77251d'
  const fill = (d, color, rim, width) => {
    ctx.fillStyle = color
    ctx.fill(path(d))
    if (rim) stroke(d, rim, width)
  }
  function stroke(d, color, width = 1) {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.stroke(path(d))
  }
  function inside(d, draw) {
    ctx.save()
    ctx.clip(path(d))
    draw()
    ctx.restore()
  }
  const gradient = (g, stops) => {
    stops.forEach((color, i) => g.addColorStop(i / (stops.length - 1), color))
    return g
  }
  const ramp = (x, y, u, v, ...stops) => gradient(ctx.createLinearGradient(x, y, u, v), stops)
  const oval = (x, y, w, h, color, a = 0) => {
    ctx.beginPath()
    ctx.ellipse(x, y, w, h, a, 0, Math.PI * 2)
    ctx.fillStyle = color
    ctx.fill()
  }
  function glow(x, y, w, h, color, a = 0, mid = color.slice(0, 7) + '25') {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(a)
    ctx.scale(w, h)
    oval(0, 0, 1, 1, gradient(ctx.createRadialGradient(0, 0, 0, 0, 0, 1),
      [color, mid, color.slice(0, 7) + '00']))
    ctx.restore()
  }

  const head = 'M-67 -37 C-109 -92 -70 -182 16 -183 C72 -184 100 -148 99 -104 C99 -83 91 -66 89 -54 Q88 -48 94 -46 C100 -44 97 -40 94 -36 C99 -25 96 -16 90 -9 C82 1 69 6.8 55 6.8 C25 7.1 -6 -2 -21 -16 Q-56 -19 -67 -37Z'
  fill(head, ramp(12, -124, 15, 10, '#fbac7e', '#ffceaa', '#ffcca3', '#fa956c'), ink, 1.8)
  inside(head, () => {
    glow(59, -42, 87, 68, '#ffdfbfff', 0, '#ffdebac0')
    glow(-13, -46, 41, 50, '#f37753c0', 0, '#f3775350')
    glow(46, -2, 62, 36, '#ffebcf9a')
    for (let w = 2; w <= 13; w += 2) stroke(head, '#bd341627', w)
    stroke('M77 -157 C119 -115 83 -70 89 -52 Q89 -48 94 -46 Q99 -43 94 -37 C100 -24 94 -12 85 -6', '#fff0bd81', 3.5)
    glow(39, -68, 47, 40, '#f469418a', 0, '#ff714839')
    glow(36, -36, 31, 18, '#ff765b99', 0.11, '#ff8e6e58')
    glow(94, -36, 12, 13, '#ff866d96')
    glow(52, -22, 24, 12, '#ffecd280')
    for (let j=0; j<3; j++) {
      const x = 23 + j * 4.4
      const y = -40 + j * .65
      stroke(new Path2D(`M${x} ${y}l-1.9 3`), '#d7654b55', 1.05)
    }
    glow(90, -43, 12, 11, '#e8684380')
    fill('M84 -40 Q89 -39 96 -44 Q95 -34 87 -35 Q88 -37 84 -40', ramp(90, -42, 90, -35, '#ff9b6670', '#c54c33a0', '#ff966400'))
    glow(91, -45, 7, 6, '#ffefc5fc')
    oval(92.5, -45, 1.95, .98, '#fff3d3', .4)
    fill('M87 -36 Q89 -37.7 91 -36.4 Q90 -36.8 87 -36', '#ac402f')
    glow(73, -11, 15, 5, '#ec70597a')
    ctx.save()
    ctx.translate(73, -18.4 - .6*smile)
    ctx.scale(1 + smile * .105, 1 + smile * .32)
    glow(-9,-1.9,5,4,'#f56a444a')
    fill('M-10 -2.2 C-4 .9 5 2.5 9 -.96 Q8.9 .2 8.2 .6 C4 4 -5.3 2 -10 -.55Z',
      ramp(-10,-2,9,1,'#68211c','#a43522','#752319'))
    oval(-9.7, -1.45, 1.29, 1.05, '#79261a', -.45)
    stroke('M-3 4.3 Q.6 5.4 4 4.7', '#fff3dcaf', .95)
    ctx.restore()

    // Brows and lashes move separately to preserve the line weight in a blink.
    const lid = Math.min(1, Math.max(0, blink + (1-blink)*squint))
    const blend = (open,closed) => open + lid*(closed-open)
    function eye(far) {
      ctx.save()
      if (far) {
        ctx.translate(92, -66)
        ctx.rotate(.16)
        ctx.scale(.305, .88)
      } else ctx.translate(44.5, -65)
      ctx.save()
      ctx.translate(far ? 0 : -4, lid * 1.1 - brow)
      ctx.rotate(tilt)
      const eyebrow = 'M-21 -28 C-12 -42 19 -57 25 -43 Q28 -33 23 -35 C5 -41 -10 -35 -21 -28Z'
      ctx.save()
      ctx.translate(0, 2)
      stroke(eyebrow, '#bd3d2228', 3)
      ctx.restore()
      fill(eyebrow, ramp(0,-46,0,-31,'#54251c','#301717'), '#381010', .9)
      stroke('M-12 -36 Q5 -48 17 -45', '#ffb67840', .85)
      ctx.restore()
      glow(4, -16 + lid * 17, 28, 16, '#d6503650', -.35, '#ec6e4c3e')
      const start = blend(-1,4)
      const top = `M-23 ${start} C${blend(-15,-13)} ${blend(-20,-4)} ${blend(11,10)} ${blend(-34,-9)} 17.4 ${blend(-13,-2)}`
      if (lid < .985) {
        // At closure the two lower curves are the reversed halves of the
        // upper cubic. They converge without a white sliver at the corners.
        const sclera = new Path2D(top)
        sclera.bezierCurveTo(blend(21,13.7),blend(8,-5.5),blend(15,6.1),blend(21,-6),blend(8,-1.825),blend(22,-4.625))
        sclera.bezierCurveTo(blend(-6,-9.75),blend(24,-3.25),-18,blend(17,0),-23,start)
        sclera.closePath()
        fill(sclera, ramp(0,-18,1,16,'#b89495','#fdf6f4','#fffefb'))
        inside(sclera, () => {
          ctx.save()
          ctx.translate((far ? -1 : 7)+gazeX, 1.35+gazeY)
          const iris = 'M-11.6 -1 C-11 -28 11.8 -28 11.8 -2 C11.8 11 7 20.4 0 20.4 C-7.8 20.4 -11.6 11 -11.6 -1Z'
          fill(iris, ramp(0,-13,0,20,'#130d12','#341515','#893417','#d76926'), '#2b0d10', 1.4)
          inside(iris, () => {
            glow(0,15,10,7,'#ffb44dda',0,'#f6832480')
            oval(2,-1,5.25,11.6,'#1d0d10')
            oval(-6,-6,4,8,'#a3758644',.18)
            stroke('M-8 9 Q-6.5 16 -3 17.2', '#ffb86d96', 1.2)
            oval(5,12,1.25,2.2,'#ffd593a8',.35)
          })

          // Attenuate the catchlights in the shadow of the descending lid.
          ctx.globalAlpha *= 1-smooth(.35,.79,lid)
          oval(-4.5,-8.4,3.05,4.25,'#fff9ef',.34)
          oval(5.4,-4.1,1.44,2.55,'#ffffff',-.08)
          oval(-6.7,-.35,.99,1.2,'#fffdfc')
          ctx.restore()
          stroke(new Path2D(top), '#270d1d29', 11)
          stroke(new Path2D(top), '#270d1d25', 7)
        })
      }
      const lash = new Path2D(top + ` Q20 ${blend(-10,-1)} 20.5 ${blend(-7,1)} C${blend(21,14)} ${blend(-36,-13)} ${blend(-12,-9)} ${blend(-29,-11)} -26 ${start-.7} Q-23 ${start+5-4*lid} -19 ${start+9-5*lid} Q-21 ${start+3-2*lid} -22 ${start}Z`)
      fill(lash, ramp(-5,-20,-5,6,'#190e12','#361519'))
      stroke(new Path2D(top), '#211012', 1.8)
      ctx.globalAlpha *= 1 - lid
      stroke(new Path2D(`M-8 ${-24+lid*24} Q10 ${-34+lid*34} 18 ${-23+lid*23}`), '#be5036b8', 1.06)
      ctx.restore()
    }
    eye(true)
    eye(false)
  })
  stroke(head, skinInk, 1.17)

  // The fringe pivots about the crown. A translucent cast shadow follows its outline.
  ctx.save()
  ctx.translate(-6, -157)
  ctx.rotate(.018 * bounce)
  ctx.translate(6, 157)
  const hair = 'M-14 -5 Q-29 -4 -41 -12 L-37 -8 Q-46 -9 -56 -19 Q-54 -14 -49 -12 C-67 -12 -85 -29 -92 -44 Q-93 -37 -90 -32 C-104 -42 -112 -65 -111 -83 Q-117 -78 -121 -78 Q-112 -89 -112 -111 C-112 -150 -79 -184 -40 -191 Q-49 -196 -61 -194 Q-42 -206 -14 -196 C25 -206 59 -188 75 -166 C91 -160 111 -128 98 -98 Q99 -111 92 -119 Q93 -106 86 -98 Q87 -107 76 -126 C78 -115 75 -111 71 -106 C69 -121 53 -130 37 -136 Q44 -126 53 -122 C26 -120 11 -126 0 -143 Q3 -121 18 -113 C-2 -115 -13 -123 -20 -139 C-19 -118 -28 -110 -21 -88 Q-30 -94 -32 -102 Q-34 -86 -18 -73 Q-22 -73 -25 -74 Q-19 -64 -16 -64 Q-11 -52 -17 -41 Q-23 -16 -14 -5Z'
  ctx.save()
  inside(head, () => {
    ctx.translate(1, 5)
    for (let w = 2; w <= 15; w += 2) stroke(hair, '#bc37200c', w)
    fill(hair, '#bd452c22')
  })
  ctx.restore()
  fill(hair, ramp(0,-203,-18,-20,'#7a4231','#55291f','#401d1b','#35181a','#5e2e23'), '#291316', 2)
  inside(hair, () => {
    glow(-47, -173, 93, 59, '#f69a535b', -.3, '#e2844332')
    glow(91, -151, 62, 53, '#e37a4085')
    glow(-91, -44, 49, 46, '#b3533499')
    const dark = '#2d131798', shade = '#2c14156a'
    fill('M-119 -76 C-89 -80 -79 -130 -43 -133 C-75 -117 -59 -75 -84 -63 Q-77 -62 -71 -66 Q-82 -50 -78 -24 L-100 -38 L-121 -78Z', ramp(-82,-116,-79,-47,'#491e1750',dark,'#a5502d65'))
    fill('M-105 -53 C-74 -62 -80 -107 -49 -114 Q-79 -93 -60 -53 Q-68 -58 -69 -62 Q-67 -43 -49 -38 Q-65 -34 -75 -40 Q-67 -20 -53 -16 Q-89 -18 -96 -54 Q-93 -49 -86 -50Z', ramp(-98,-87,-65,-36,'#331519','#613226','#361719'))
    fill('M-21 -171 C-29 -138 4 -110 -19 -81 L-6 -59 Q-37 -53 -51 -72 Q-45 -69 -39 -72 Q-58 -94 -43 -124 C-55 -115 -63 -103 -63 -90 Q-70 -147 -21 -171Z', ramp(-51,-149,-23,-82,'#62302330',dark,'#753722'))
    fill('M-42 -72 Q-65 -101 -34 -143 Q-53 -111 -29 -89 L-21 -74 Q-50 -83 -47 -103 Q-52 -86 -42 -72', shade)
    fill('M-37 -163 C-31 -139 -33 -116 -20 -101 Q-12 -90 -11 -96 L-3 -109 Q11 -103 24 -107 Q0 -127 5 -137 Q20 -101 65 -104 L53 -125 Q77 -105 75 -94 Q89 -96 93 -111 L112 -88 L99 -142 Q82 -156 63 -153Z', dark)
    fill('M51 -181 Q92 -165 86 -119 Q98 -138 76 -165 Q106 -139 93 -104 Q89 -121 72 -126 L75 -105 Q56 -134 41 -140 Q63 -140 51 -181Z',ramp(84,-172,89,-110,'#84432b00','#55251c','#371318'))
    fill('M-16 -190 C20 -186 39 -142 60 -137 Q55 -141 54 -149 Q80 -142 79 -113 Q76 -120 67 -124 Q76 -114 68 -95 Q64 -113 40 -123 Q47 -114 54 -112 Q3 -109 -16 -152 Q-11 -125 21 -109 Q-18 -110 -24 -153 Q-26 -178 -16 -190Z',ramp(3,-187,27,-109,'#78392300','#7b3b25','#53221b','#351519'))
    fill('M-20 -171 Q-7 -131 28 -121 Q21 -126 18 -132 Q28 -126 44 -124 Q26 -132 12 -154 Q30 -131 56 -129 C15 -154 18 -181 -20 -171Z',ramp(3,-184,9,-119,'#ba623600','#c6623338','#fc985031'))
    fill('M-106 -69 Q-108 -128 -64 -160 Q-85 -140 -86 -123 Q-59 -173 -19 -171 C-69 -159 -60 -97 -105 -83 Q-93 -91 -89 -103 Q-103 -91 -106 -69Z',ramp(-95,-161,-72,-98,'#e9844533','#8b432d8c','#4a211f'))
    fill('M-62 -89 Q-60 -133 -31 -153 Q-45 -140 -48 -112 Q-38 -121 -32 -151 C-27 -126 -51 -98 -32 -81 Q-63 -105 -50 -122 Q-60 -111 -62 -89Z',ramp(-53,-142,-34,-91,'#de75421a','#a2583549','#e9794044'))
    // Warm broken reflections along the transverse curve of the hair.
    glow(-64,-146,65,19,'#ffb25c50',-.58)
    glow(22,-166,64,19,'#ffac6665',.24)
    fill('M-104 -116 Q-90 -150 -56 -165 Q-68 -156 -72 -148 Q-59 -160 -42 -165 L-48 -159 Q-30 -166 -18 -164 Q-38 -161 -53 -149 L-50 -155 Q-68 -147 -75 -137 L-73 -143 Q-92 -133 -104 -116', ramp(-84,-146,-74,-130,'#ffc06832','#ffb86b65','#fd914500'))
    fill('M-9 -175 Q10 -181 30 -171 L23 -172 Q38 -165 55 -165 Q47 -162 41 -163 Q51 -156 61 -156 Q47 -154 30 -163 L35 -158 Q25 -163 18 -164 Q21 -161 23 -158 Q10 -165 2 -165 L6 -167Z', ramp(1,-177,0,-157,'#ffd69408','#ffb96861','#ff9a5104'))
    for (let d of [
      'M-105 -133 Q-79 -180 -25 -183 Q-74 -177 -105 -133',
      'M-80 -142 Q-65 -167 -35 -173 Q-62 -165 -80 -142',
      'M-92 -94 Q-77 -114 -74 -130 Q-75 -112 -92 -94',
      'M-52 -131 Q-47 -149 -23 -161 Q-42 -150 -52 -131',
      'M-29 -156 Q-23 -134 -14 -128 Q-27 -135 -29 -156',
      'M-2 -185 C32 -197 50 -168 69 -161 Q42 -174 39 -176 Q24 -188 -2 -185',
      'M34 -152 Q44 -141 62 -138 Q43 -139 34 -152',
      'M83 -152 Q97 -140 96 -119 Q94 -138 83 -152',
      'M-104 -79 Q-102 -63 -91 -54 Q-105 -62 -104 -79'
    ]) fill(d, '#ffc17d47')
    for (const strand of [
      'M-89 -132 Q-77 -166 -43 -176',
      'M-100 -117 Q-93 -134 -86 -139',
      'M-100 -82 Q-80 -96 -73 -123',
      'M-76 -48 Q-85 -64 -72 -94',
      'M-48 -102 Q-50 -114 -40 -138',
      'M-42 -137 Q-33 -155 -22 -161',
      'M-2 -156 Q4 -141 17 -135',
      'M6 -171 Q25 -162 36 -155',
      'M30 -171 Q50 -150 63 -148',
      'M82 -152 Q91 -141 91 -128',
    ]) stroke(strand, '#ee9e6442', .61)
    fill('M-30 -175 Q-13 -201 20 -185 Q-4 -194 -13 -170 Q-9 -183 0 -186 Q-11 -185 -24 -158 Q-22 -172 -16 -179Z', ramp(-15,-191,-15,-161,'#48241e00','#5b251b4e','#4316190a'))
    stroke(hair, ramp(-16,-196,-7,-65,'#ffcb778a','#ffa75c1b','#ffaf6900'), 7)
    stroke('M-101 -147 Q-79 -184 -28 -190 M17 -196 Q53 -190 73 -166 M80 -161 Q101 -144 99 -119', '#ffdd9aa6', 1.6)
  })
  stroke(hair, '#32151a', 1.5)
  ctx.save()
  ctx.translate(-17, -181)
  ctx.rotate(bounce * .12 + Math.sin(time * 3) * .014)
  const tuft = 'M-10 -7 Q10 -45 33 -23 Q16 -27 7 -6'
  fill(tuft, ramp(0,-29,2,-7,'#b9693e','#864027','#874331'), ramp(0,-16,0,-6,'#32151a','#32151a00'), 1.8)
  stroke('M-5 -12 Q11 -33 26 -25', '#ffc57788', 1.8)
  ctx.restore()
  ctx.restore()

  const ear = 'M-13 -44 C-17 -65 -38 -74 -54 -62 C-68 -52 -65 -29 -48 -19 Q-29 -9 -17 -20'
  glow(-29,-26,24,17,'#9c341666')
  fill(ear + ' Q-11 -24 -9 -35 Q-9 -40 -13 -44', ramp(-40,-68,-37,-15,'#ffb38a','#ffdbb6','#ffbd93','#f99164'))
  glow(-15,-24,10,9,'#fb996dff',0,'#fb996d86')
  glow(-12,-33,10,13,'#ffc69aff',0,'#ffc69ac0')
  stroke(ear, skinInk, 1.9)
  glow(-32,-36,27,17,'#ffe1baee')
  stroke('M-59 -50 Q-52 -71 -32 -64', '#ffe7bca1', 2.2)
  const concha = 'M-49 -32 C-58 -49 -35 -62 -27 -46 Q-34 -39 -24 -32 Q-38 -22 -49 -32Z'
  fill(concha, ramp(-42,-52,-43,-28,'#ae402c','#f28a5f','#ffb07f'))
  stroke('M-49 -32 C-58 -49 -35 -62 -27 -46 Q-34 -39 -24 -32', ramp(-43,-52,-47,-30,'#82261b','#b63c2488'),1.3)
  fill('M-28 -46 Q-39 -45 -38 -36 Q-41 -47 -28 -48 Q-35 -36 -24 -32 Q-38 -34 -28 -46', '#b9472cc7')
  glow(-22,-32,9,8,'#ffe7c4f0')
  stroke('M-49 -28 Q-42 -22 -32 -25', '#ffdeb782',1.1)
  ctx.restore()
}
