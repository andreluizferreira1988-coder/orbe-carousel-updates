#!/usr/bin/env python3
"""Preview visual (simulacao) dos modos do plugin - nao e render do AE."""
import math, pathlib
from PIL import Image, ImageDraw, ImageFont

FB = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FR = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
BG = (16, 17, 20); CARD = (29, 32, 38); TXT = (245, 242, 234)
ACC = (200, 245, 66); MUT = (154, 161, 173)
CORES = [(200,245,66),(56,225,255),(255,77,141),(255,207,63),(108,92,231),(88,179,104)]
OUT = pathlib.Path.home() / "workspace/your_files/carrossel-ae"
OUT.mkdir(parents=True, exist_ok=True)

def fonte(tam, bold=True):
    return ImageFont.truetype(FB if bold else FR, tam)

def card(d, cx, cy, w, h, i, alpha=255, rot=0):
    cor = CORES[i % len(CORES)]
    img = Image.new("RGBA", (int(w)+8, int(h)+8), (0,0,0,0))
    dd = ImageDraw.Draw(img)
    mascara=Image.new("L",(int(w)+8,int(h)+8),0)
    ImageDraw.Draw(mascara).rounded_rectangle([4,4,w+4,h+4], radius=max(6,int(w*0.07)), fill=255)
    fundo=Image.new("RGBA",(int(w)+8,int(h)+8),CARD+(alpha,))
    ImageDraw.Draw(fundo).ellipse([w*0.45,-h*0.25,w*1.25,h*0.35], fill=cor+(int(alpha*0.35),))
    img.paste(fundo,(0,0),mascara)
    dd.rounded_rectangle([4,4,w+4,h+4], radius=max(6,int(w*0.07)), outline=cor+(alpha,), width=max(2,int(w*0.02)))
    dd.text((w*0.12,h*0.1), f"0{i+1}", font=fonte(max(11,int(w*0.16))), fill=cor+(alpha,))
    dd.text((w*0.12,h*0.68), "CARD", font=fonte(max(10,int(w*0.15))), fill=TXT+(alpha,))
    dd.rectangle([w*0.12,h*0.84,w*0.5,h*0.9], fill=cor+(alpha,))
    if rot:
        img = img.rotate(rot, expand=True, resample=Image.BICUBIC)
    return img, (int(cx-img.width/2), int(cy-img.height/2))

def colar(base, cx, cy, w, h, i, alpha=255, rot=0):
    img, pos = card(None, cx, cy, w, h, i, alpha, rot)
    base.alpha_composite(img, pos)

def painel(titulo, desenhar, w=760, h=560):
    img = Image.new("RGBA", (w,h), BG+(255,))
    d = ImageDraw.Draw(img)
    d.ellipse([w*0.65,-h*0.4,w*1.3,h*0.3], fill=ACC+(26,))
    desenhar(img, d, w, h)
    d.rounded_rectangle([18,h-58,18+d.textlength(titulo,font=fonte(25))+28,h-14], radius=12, fill=(0,0,0,190))
    d.text((32,h-48), titulo, font=fonte(25), fill=TXT)
    return img

def cilindro(rot_graus=0):
    def desenhar(img, d, w, h):
        n=6; itens=[]
        for i in range(n):
            a=math.radians(rot_graus+i*360/n)
            itens.append((math.cos(a), i, a))
        for cos_a, i, a in sorted(itens):
            esc=0.62+0.38*((cos_a+1)/2)
            colar(img, w/2+math.sin(a)*w*0.34, h/2, 210*esc, 262*esc, i,
                  alpha=int(90+165*((cos_a+1)/2)))
    return desenhar

def linear(img, d, w, h):
    for i in range(5):
        x=w/2+(i-2)*w*0.21; esc=1-abs(i-2)*0.16
        colar(img, x, h/2, 205*esc, 256*esc, i, alpha=int(255-abs(i-2)*45))

def circular(img, d, w, h):
    for i in range(8):
        a=math.radians(i*45)
        colar(img, w/2+math.sin(a)*w*0.3, h/2-math.cos(a)*h*0.3, 118, 148, i, rot=-math.degrees(a))

def caminho(img, d, w, h):
    pts=[(x, h/2+math.sin(x/w*math.pi*4)*h*0.16) for x in range(0,w,8)]
    d.line(pts, fill=ACC+(110,), width=4)
    for i in range(6):
        u=i/6+0.04; x=u*w
        y=h/2+math.sin(u*math.pi*4)*h*0.16
        rot=-math.degrees(math.atan(math.cos(u*math.pi*4)*h*0.16*math.pi*4/w))
        colar(img, x, y, 132, 165, i, rot=rot)

def exponencial(img, d, w, h):
    for i in range(6):
        esc=0.3*(1.36**i); x=w*0.09+i*w*0.145
        colar(img, x, h*0.72-90*esc, 150*esc, 188*esc, i, alpha=int(120+22*i))

def texto3d(img, d, w, h):
    palavras=["GIRA","CHAMA","OLHA","VENDE","SALVA","POSTA"]
    itens=[]
    for i,p in enumerate(palavras):
        a=math.radians(i*60); itens.append((math.cos(a),i,a,p))
    for cos_a,i,a,p in sorted(itens):
        esc=0.55+0.45*((cos_a+1)/2)
        f=fonte(int(46*esc)); tw=d.textlength(p,font=f)
        cor=CORES[i%len(CORES)] if cos_a>0.5 else MUT
        d.text((w/2+math.sin(a)*w*0.33-tw/2, h/2-30*esc), p, font=f, fill=cor+(int(90+165*((cos_a+1)/2)),))

folha = Image.new("RGBA", (1560, 1780), (10,11,13,255))
d = ImageDraw.Draw(folha)
d.text((40,32), "Carrossel Animado — Alpha 0.2 (nome provisório)", font=fonte(40), fill=TXT)
d.text((40,86), "Preview simulado dos modos · o plugin cria tudo editável dentro do After Effects",
       font=fonte(24, False), fill=MUT)
modos=[("Cilindro / Hexágono 3D", cilindro(18)), ("Linear / Apple", linear),
       ("Circular 2D", circular), ("Caminho em S", caminho),
       ("Exponencial", exponencial), ("Texto 3D", texto3d)]
for idx,(titulo,fn) in enumerate(modos):
    p=painel(titulo, fn)
    folha.alpha_composite(p, (40+(idx%2)*780, 140+(idx//2)*540))
folha.convert("RGB").save(OUT/"preview-modos.png")
print("preview-modos.png")

frames=[]
for k in range(36):
    f=painel("Cilindro 3D girando", cilindro(k*10), w=720, h=720)
    frames.append(f.convert("RGB"))
frames[0].save(OUT/"preview-cilindro.gif", save_all=True, append_images=frames[1:],
               duration=90, loop=0)
print("preview-cilindro.gif")
