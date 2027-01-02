//# allFunctionsCalledOnLoad
/* ================================================================
   O LUAR: a lua, o céu da noite e a conta da luz de cada hora.

   A noite tinha só um resto de luz ambiente: o chão media de 1 a 3 em 255 e a
   arma sumia na mão. O sol passa a noite apagado, mas as luzes dele continuam
   na cena; de noite elas viram a LUA. Nenhuma luz nasce nem some (contagem de
   luzes é recompilação de shader), e a sombra que já era desenhada passa a
   servir para alguma coisa.

   A lua fica PARADA no céu: sombra que gira refaz todas as cascatas, e a noite
   do jogo corre depressa (1,4° por segundo).
   ================================================================ */
const G = Math.PI / 180;
export const LUA_ELEV = 40, LUA_AZIM = 335;       // graus, na mesma convenção do sol (js/env.js)
export const DIR_LUA = Object.freeze((() => {
  const t = (90 - LUA_ELEV) * G, a = LUA_AZIM * G;
  return [Math.sin(t) * Math.sin(a), Math.cos(t), Math.sin(t) * Math.cos(a)];
})());

const suave = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/* quanto de lua há com o sol nesta elevação (graus). O sol já se apagou aos
   −4°, e só daí para baixo a lua acende: as duas usam as mesmas luzes, então a
   troca de direção acontece com intensidade zero */
export const luaK = elevDeg => suave(-elevDeg, 4, 12);

export const LUZ_DA_NOITE = Object.freeze({
  lua: 0.56,                       // intensidade da direcional (sol: 1,8)
  corLua: [0.46, 0.66, 1.0],
  hemi: 0.56, ambiente: 0.05, reflexo: 0.1,
  exposicao: 0.34,                 // a de sempre: janela, clarão e lanterna não mudam de brilho
});

/* Desenha a noite no céu que já existe: nem malha, nem comando a mais. De dia
   é um `if` de uniforme; de noite a nuvem perde as duas oitavas mais finas (4
   leituras de textura a menos, que no escuro não se veem) e a via láctea gasta
   2: o pixel do céu noturno não fica mais caro do que era. Devolve os
   uniformes, ou null se o Sky mudou. */
export function ceuDaNoite(THREE, material) {
  const f = material && material.fragmentShader, SAIDA = 'gl_FragColor = vec4( texColor', OITAVA = 'value += amplitude * noise( p );', NUVEM = 'texColor = mix( texColor, cloudColor, cloudMask * cloudDensity );';
  if (!f || !f.includes(SAIDA) || !f.includes(NUVEM) || !f.includes('// Clouds') || !f.includes(OITAVA)) {
    console.warn('[céu] o Sky do three mudou: a noite fica sem lua nem via láctea');
    return null;
  }
  const u = { uLua: { value: new THREE.Vector3(...DIR_LUA) }, uNoite: { value: 0 }, uLimpo: { value: 1 } };
  Object.assign(material.uniforms, u);
  material.fragmentShader = f
    .replace('float fbm(', 'uniform vec3 uLua; uniform float uNoite, uLimpo;\nfloat fbm(')
    .replace(OITAVA, `if ( i > 2 && uNoite == 1.0 ) break;\n${OITAVA}`)
    .replace('// Clouds', 'float nuvem = 0.0;\n// Clouds')
    .replace(NUVEM, `${NUVEM}\nnuvem = cloudMask;`)
    .replace(SAIDA, `if ( uNoite > 0.0 ) {
      float h = max( direction.y, 0.0 ), m = dot( direction, uLua );
      // o horizonte é mais claro que o alto: é contra ele que gente e árvore viram silhueta
      vec3 noite = mix( vec3( 0.150, 0.335, 0.640 ) * ( 1.15 - 0.15 * uLimpo ), vec3( 0.012, 0.030, 0.088 ), sqrt( h ) );
      float perto = max( m, 0.0 ), p2 = perto * perto, p8 = p2 * p2 * p2 * p2, p32 = p8 * p8 * p8 * p8;
      noite += vec3( 0.10, 0.17, 0.28 ) * ( 0.55 * p2 * p2 * p2 + 1.3 * p32 * p32 * p32 ) * ( 0.35 + 0.65 * uLimpo );
      // via láctea: uma faixa larga que atravessa o céu, rasgada pelo ruído das nuvens
      float faixa = dot( direction, vec3( 0.7071, 0.3536, -0.6124 ) );
      faixa = max( 1.0 - faixa * faixa * 7.0, 0.0 ) * smoothstep( 0.03, 0.35, h ) * uLimpo;
      if ( faixa > 0.0 ) {
        vec2 r = vec2( dot( direction, vec3( 0.65, 0.0, 0.75 ) ), direction.y ) * 7.0;
        noite += vec3( 0.120, 0.130, 0.200 ) * faixa * faixa * faixa * ( noise( r ) * 0.9 + noise( r * 3.1 + 9.0 ) * 0.6 - 0.15 );
      }
      // nuvem de noite: tampa as estrelas do fundo e acende em volta da lua
      noite = mix( noite, vec3( 0.040, 0.065, 0.115 ) + vec3( 0.20, 0.26, 0.36 ) * p8, nuvem * 0.6 );
      float disco = smoothstep( 0.99960, 0.99968, m );
      if ( disco > 0.0 ) {
        vec3 lado = normalize( cross( uLua, vec3( 0.0, 1.0, 0.0 ) ) );
        vec2 q = vec2( dot( direction, lado ), dot( direction, cross( lado, uLua ) ) );
        float mares = smoothstep( 0.42, 0.72, noise( q * 95.0 + 40.0 ) );
        noite = mix( noite, vec3( 7.0, 7.3, 7.6 ) * ( 1.0 - 0.42 * mares ), disco * ( 0.25 + 0.75 * uLimpo ) * ( 1.0 - nuvem * 0.5 ) );
      }
      texColor += noite * uNoite;
    }
    ${SAIDA}`);
  material.needsUpdate = true;
  return u;
}

/* brilho e tom de cada estrela, sem tocar no sorteio do mundo: poucas fortes,
   muitas fracas, algumas azuis e algumas quentes */
export function coresDasEstrelas(n) {
  const c = new Float32Array(n * 3), acaso = i => { const s = Math.sin(i * 127.1) * 43758.5453; return s - Math.floor(s); };
  for (let i = 0; i < n; i++) {
    const b = 0.35 + 1.15 * acaso(i + 1) ** 3, q = acaso(i + 7919) - 0.5;
    c[i * 3] = b * (1 + 0.25 * q); c[i * 3 + 1] = b; c[i * 3 + 2] = b * (1 - 0.3 * q);
  }
  return c;
}
