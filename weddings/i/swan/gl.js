const GL=(()=>{const h="attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;v.y=1.-v.y;gl_Position=vec4(p,0,1);}",p=t=>new Promise((n,i)=>{const e=new Image;e.onload=()=>n(e),e.onerror=i,e.src=t});function f(t,n,i){const e=t.getContext("webgl",{alpha:!1,antialias:!1,preserveDrawingBuffer:!1});if(!e)return null;const l=(o,c)=>{const a=e.createShader(o);if(e.shaderSource(a,c),e.compileShader(a),!e.getShaderParameter(a,e.COMPILE_STATUS))throw Error(e.getShaderInfoLog(a));return a},r=e.createProgram();e.attachShader(r,l(e.VERTEX_SHADER,h)),e.attachShader(r,l(e.FRAGMENT_SHADER,"precision highp float;varying vec2 v;"+n)),e.linkProgram(r),e.useProgram(r),e.bindBuffer(e.ARRAY_BUFFER,e.createBuffer()),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),e.STATIC_DRAW);const v=e.getAttribLocation(r,"p");e.enableVertexAttribArray(v),e.vertexAttribPointer(v,2,e.FLOAT,!1,0,0);const x={},m=o=>x[o]??(x[o]=e.getUniformLocation(r,o));let u=0;const g={g:e,tex(o,c){const a=u++;e.activeTexture(e.TEXTURE0+a),e.bindTexture(e.TEXTURE_2D,e.createTexture()),e.pixelStorei(e.UNPACK_COLORSPACE_CONVERSION_WEBGL,e.NONE),e.texImage2D(e.TEXTURE_2D,0,e.RGB,e.RGB,e.UNSIGNED_BYTE,c);for(const T of[e.TEXTURE_WRAP_S,e.TEXTURE_WRAP_T])e.texParameteri(e.TEXTURE_2D,T,e.CLAMP_TO_EDGE);e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.uniform1i(m(o),a)},set(o,...c){e["uniform"+c.length+"f"](m(o),...c)},size(){const o=Math.min(devicePixelRatio||1,i),c=Math.round(t.clientWidth*o),a=Math.round(t.clientHeight*o);c&&(t.width!=c||t.height!=a)&&(t.width=c,t.height=a,e.viewport(0,0,c,a)),g.set("R",t.width||1,t.height||1)},draw(){e.drawArrays(e.TRIANGLES,0,3)}};return g}const s="float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n2(p);p=p*2.03+7.1;a*=.5;}return s;}",d=s+`
uniform vec2 R,Lp;uniform vec4 B;uniform float gold,open,glow,T;uniform sampler2D tn,tm;
// leather grain: pebbled cells plus a fine tooth
float grain(vec2 p){vec2 i=floor(p),f=fract(p);float d=1.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=vec2(h(i+g),h(i+g+19.7));d=min(d,length(g+o-f));}return d;}
float ht(vec2 p){return grain(p*95.)*.55+fb(p*26.)*.9+n2(p*420.)*.15;}
void main(){
 vec2 px=v*R; float H=B.w; vec2 p=(px-B.xy-vec2(B.z*.5,0.))/H; // y 0..1 down, x centred
 float hw=B.z*.5/H; bool inside=abs(p.x)<hw&&p.y>0.&&p.y<1.;
 vec2 l=(Lp-B.xy-vec2(B.z*.5,0.))/H; float u=abs(p.x)/hw;
 float tip=.475; float c=cos(open); float ty=tip*c;
 float soft=.028*exp(-u*u*60.);
 float yT=ty*(1.-u)-soft*c; float yB=1.-(1.-.455)*(1.-u)+soft; float yS=tip*(1.-u)-.012; // side panels' top edge
 float reg= p.y<yT?0.: p.y>yB?2.: 1.;            // 0 top flap,1 sides,2 bottom flap
 bool lining=reg==1.&&p.y<yS;                    // the inside, seen once the flap lifts
 float k=1./sqrt(1.+pow(tip/hw,2.));             // distance to a crease in envelope units
 float dT=(p.y-yT)*k,dB=(yB-p.y)*k;
 vec2 e=vec2(.0011,0.); vec2 q=p+vec2(reg*3.1,0.); if(reg==0.)q.y=q.y/max(c,.15);
 float g0=ht(q); vec3 N=normalize(vec3((ht(q+e.xy)-g0)*-.42,(ht(q+e.yx)-g0)*-.42,1.));
 float ed=p.x<0.?(p.x+hw):(hw-p.x); vec2 uv=vec2(p.x<0.?ed/.66:1.-ed/.66,p.y); float cov=0.,ao=1.,ln=0.;vec3 en=vec3(0,0,1);
 if(reg>0.&&ed<.33&&inside){vec3 a=texture2D(tn,uv).xyz;vec2 mk=texture2D(tm,uv).rg;cov=mk.x;ln=mk.y;en=vec3((a.x-.5)*2.,-(a.y-.5)*2.,0.);en.z=sqrt(max(.05,1.-dot(en.xy,en.xy)));ao=a.z;N=normalize(vec3(N.xy*(1.-.35*cov)+en.xy*1.25,1.));}
 // piping bulges along the creases
 float pipeT=exp(-pow((p.y-yT)*k/.0019,2.)),pipeB=exp(-pow((p.y-yB)*k/.0019,2.));
 float pipe=max(pipeT,pipeB*step(0.,p.y-yT)); if(open>.05&&c<.02)pipe=pipeB;
 vec3 P=vec3(p,0.),Lv=vec3(l,.34)-P; float dl=length(Lv); vec3 Ld=Lv/dl; float at=1./(1.+dl*dl*3.6);
 vec3 V3=vec3(0,0,1),Hh=normalize(Ld+V3); float df=max(dot(N,Ld),0.),sp=pow(max(dot(N,Hh),0.),26.);
 vec3 base=mix(vec3(.098,.016,.018),vec3(.050,.008,.010),fb(p*5.+reg)); if(reg==0.)base*=1.22; if(reg==2.)base*=vec3(.92,.86,.80);
 vec3 warm=vec3(1.,.80,.60);
 vec3 col=base*(.36+2.9*df*at*warm)*mix(1.,ao,.75)+warm*sp*at*.20; {float dp=fb(p*vec2(3.1,2.3)+vec2(T*.018,-T*.011)); col*=mix(.70,1.32,smoothstep(.36,.66,dp));}
 // gold leaf runs outward from the seal
 float r=length((p-vec2(0.,tip))*vec2(1.,.82)),jag=fb(p*18.)*.10; float lay=smoothstep(0.,.07,gold-r-jag)*ln; float wave=exp(-pow((gold-r-jag-.03)/.05,2.))*ln;
 float env=.5+.5*sin(en.x*5.+en.y*4.+l.x*3.+1.); vec3 gd=mix(vec3(.26,.075,.018),vec3(1.,.53,.20),env*.75+.25*df)*(.26+1.55*df*at)*ao+vec3(1.,.80,.5)*pow(max(dot(N,Hh),0.),22.)*at*1.1;
 col=mix(col,gd,lay*.55); col+=vec3(1.,.60,.24)*lay*(.75+.25*sin(T*2.4+r*22.)); col+=vec3(1.,.74,.40)*wave*2.4; col+=vec3(1.,.42,.12)*smoothstep(0.,.12,gold-r)*cov*.045;
 vec3 pg=mix(vec3(.42,.22,.12),vec3(1.,.80,.55),.30+.65*df*at*1.6); col=mix(col,pg,pipe*.9);
 // shadows cast by the flaps
 if(reg>0.)col*=1.-.72*exp(-max(dT,0.)/.016)*step(.05,c)*(1.-pipe);
 if(reg==1.)col*=1.-.60*exp(-max(dB,0.)/.012)*(1.-pipe);
 if(lining){float f=fb(p*7.+3.);col=mix(vec3(.36,.15,.10),vec3(.80,.47,.34),clamp(p.y/tip,0.,1.)*.9+f*.2);col*=.62+glow*1.1;float ws=smoothstep(.0,.02,yS-p.y);col=mix(vec3(1.,.78,.5),col,ws);}
 // light coming out of the pocket
 vec2 m=p-vec2(0.,tip); float s=glow; float an=atan(m.y,m.x); float rays=.65+.35*sin(an*17.+T*.6)*sin(an*7.-T*.35);
 col+=vec3(1.,.66,.32)*s*(.022/(dot(m,m)+.010))*rays*(.55+.45*s); {vec2 w=vec2(m.x,(m.y+tip*(1.-c)*.42)/max(.35,(1.-c)*1.9)); col+=vec3(1.,.90,.70)*s*2.6*exp(-dot(w,w)*120.)*step(.06,1.-c);} col+=vec3(1.,.62,.28)*s*.5*exp(-length(m)*3.)*(lay+.3);
 if(!inside){ // the table: dark velvet with candlelight
  float d=length(max(abs(px-B.xy-B.zw*.5)-B.zw*.5,0.))/H; float nap=fb(px/H*vec2(7.,9.))*.7+n2(px/H*330.)*.3; vec2 a=(px-R*.5)/H;
  col=mix(vec3(.050,.010,.018),vec3(.19,.045,.05),nap*at*2.2); col*=1.-.82*exp(-d/.045);
  col+=vec3(1.,.55,.24)*s*.05/(dot(a,a)+.12);
 }else{float edg=min(min(hw-abs(p.x),p.y),1.-p.y);if(B.z<R.x-2.)col*=smoothstep(0.,.004,edg)*.75+.25;}
 col*=1.-.30*pow(length((v-.5)*vec2(1.1,1.2)),2.4)*2.;
 col+=(h(px+T)-.5)*.018; gl_FragColor=vec4(pow(clamp(col*1.02/(1.+col*.30),0.,1.),vec3(.66)),1.);
}`,y=s+`
uniform vec2 R,I,F;uniform float T,hz,zoom,night,rip;uniform sampler2D tx;
void main(){vec2 s=R/I;float k=max(s.x,s.y)*zoom;vec2 c=(v*R-R*F)/(I*k)+F;vec2 u=c;
 float d=max(0.,c.y-hz)/(1.-hz);
 if(d>0.){float a=.0009+.0055*d;float y=log(1.+d*9.);u.x+=a*(sin(y*46.-T*1.5+n2(vec2(c.x*22.,y*9.-T*.4))*5.)+.7*(n2(vec2(c.x*60.,y*30.-T*.9))-.5)*2.);u.y+=a*.9*sin(y*30.-T*1.1+c.x*26.);
  vec2 w=vec2((v.x-.5)*R.x/R.y,(v.y-.86)*3.4);float r=length(w);u.y+=rip*.004*sin(r*70.-T*4.)*exp(-r*3.2);}
 vec3 col=texture2D(tx,u).rgb;
 if(d>0.){float g=pow(n2(vec2(c.x*150.,log(1.+d*9.)*120.-T*1.2)),9.);col+=mix(vec3(1.,.86,.62),vec3(1.,.72,.4),night)*g*mix(.42,.16,night)*smoothstep(.22,.0,abs(c.x-.5)-.08*d-.04);}
 else if(night>.5){vec2 q=floor(c*vec2(420.,262.));float st=step(.9972,h(q))*smoothstep(.62,.1,c.y);vec2 f=fract(c*vec2(420.,262.))-.5;col+=st*exp(-dot(f,f)*22.)*(.55+.45*sin(T*1.6+h(q+3.)*40.))*vec3(1.,.93,.85);}
 gl_FragColor=vec4(col,1.);}`;return{async envelope(t){const[n,i]=await Promise.all([p("img/emboss-n.webp"),p("img/emboss-m.webp")]),e=f(t,d,2);return e?(e.tex("tn",n),e.tex("tm",i),e):null},async lake(t,n,i){const e=await p(n),l=f(t,y,1.5);return l?(l.tex("tx",e),l.set("I",e.width,e.height),l.set("hz",i.hz),l.set("night",i.night?1:0),l.set("F",.5,i.fy),l):(t.outerHTML=`<img class="lake" style="object-fit:cover" src="${n}" alt="">`,null)},load:p}})();
