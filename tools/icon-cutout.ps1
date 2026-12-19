# 아이콘 배경 지우기: 생성한 PNG(흰 배경)에서 가장자리와 이어진 흰색만 투명하게 하고, 그림에 맞게 잘라 정사각 N px로 줄인다.
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File scripts\icon-cutout.ps1 -In <생성 PNG 폴더> -Out <결과 폴더> [-Names talk,user] [-Size 96]
# 캐릭터(흰 원 안에 넣는 av_*)는 배경을 지우지 말 것 — 판다·유니콘의 흰 부분이 빠짐 (AGENTS.md 아이콘 항목).
param([Parameter(Mandatory=$true)][string]$In, [Parameter(Mandatory=$true)][string]$Out, [string[]]$Names, [int]$Size = 96)
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System; using System.Drawing; using System.Drawing.Imaging; using System.Collections.Generic; using System.Runtime.InteropServices;
public static class Cut {
  public static void Run(string src, string dst, int size) {
    var bmp = new Bitmap(src); int w=bmp.Width,h=bmp.Height;
    var img = new Bitmap(w,h,PixelFormat.Format32bppArgb);
    using(var g=Graphics.FromImage(img)) g.DrawImage(bmp,0,0,w,h);
    var bd=img.LockBits(new Rectangle(0,0,w,h),ImageLockMode.ReadWrite,PixelFormat.Format32bppArgb);
    var px=new byte[w*h*4]; Marshal.Copy(bd.Scan0,px,0,px.Length);
    Func<int,bool> white = i => px[i*4]>=232 && px[i*4+1]>=232 && px[i*4+2]>=232;
    var seen=new bool[w*h]; var q=new Queue<int>();
    for(int x=0;x<w;x++){q.Enqueue(x);q.Enqueue((h-1)*w+x);} for(int y=0;y<h;y++){q.Enqueue(y*w);q.Enqueue(y*w+w-1);}
    while(q.Count>0){int i=q.Dequeue(); if(i<0||i>=w*h||seen[i]||!white(i)) continue; seen[i]=true; int x=i%w;
      q.Enqueue(i-w);q.Enqueue(i+w); if(x>0)q.Enqueue(i-1); if(x<w-1)q.Enqueue(i+1);}
    int minx=w,miny=h,maxx=0,maxy=0;
    for(int i=0;i<w*h;i++){ if(seen[i]){px[i*4+3]=0;continue;} int x=i%w,y=i/w; if(x<minx)minx=x; if(x>maxx)maxx=x; if(y<miny)miny=y; if(y>maxy)maxy=y; }
    // soften the edge: pixels next to removed background that are light get partial alpha
    for(int i=0;i<w*h;i++){ if(seen[i]) continue; int x=i%w; bool nb=(i>=w&&seen[i-w])||(i+w<w*h&&seen[i+w])||(x>0&&seen[i-1])||(x<w-1&&seen[i+1]);
      if(nb){ int mn=Math.Min(px[i*4],Math.Min(px[i*4+1],px[i*4+2])); if(mn>180) px[i*4+3]=(byte)Math.Max(0,Math.Min(255,(255-mn)*255/75)); } }
    Marshal.Copy(px,0,bd.Scan0,px.Length); img.UnlockBits(bd);
    int bw=maxx-minx+1,bh=maxy-miny+1,s=Math.Max(bw,bh),pad=s/24; s+=pad*2;
    var sq=new Bitmap(s,s,PixelFormat.Format32bppArgb);
    using(var g=Graphics.FromImage(sq)){g.Clear(Color.Transparent); g.DrawImage(img,new Rectangle((s-bw)/2,(s-bh)/2,bw,bh),new Rectangle(minx,miny,bw,bh),GraphicsUnit.Pixel);}
    var outb=new Bitmap(size,size,PixelFormat.Format32bppArgb);
    using(var g=Graphics.FromImage(outb)){g.InterpolationMode=System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic; g.PixelOffsetMode=System.Drawing.Drawing2D.PixelOffsetMode.HighQuality; g.Clear(Color.Transparent); g.DrawImage(sq,0,0,size,size);}
    outb.Save(dst,ImageFormat.Png);
  }
}
"@
New-Item -ItemType Directory -Force $Out | Out-Null
if ($Names) { $Names = @($Names | ForEach-Object { $_ -split "," } | Where-Object { $_ }) }
if (-not $Names) { $Names = Get-ChildItem -Path $In -Filter *.png | ForEach-Object { $_.BaseName } }
foreach ($n in $Names) { [Cut]::Run((Join-Path $In "$n.png"), (Join-Path $Out "$n.png"), $Size); "$n -> $(Join-Path $Out "$n.png")" }
