//# allFunctionsCalledOnLoad
/* ================================================================
   AMBIENTE DINÂMICO — ciclo dia/noite, estrelas, chuva e neve.
   Horário e clima vêm do js/climate.js (determinístico por seed+tempo,
   compartilhado com o BR); aqui fica só a APRESENTAÇÃO: luz, céu, fog,
   golden hour, partículas e a suavização (weatherK) das transições.
   ================================================================ */
import * as THREE from 'three';
import { todStep, weatherAt, windAt, goldenHourK } from './climate.js';
import { DIR_LUA, LUZ_DA_NOITE as LUAR, luaK, ceuDaNoite, coresDasEstrelas } from './luar.js';

/* A COR DO CÉU NA TELA, numa conta só. O céu cru vai de 0,1 a mais de 10. Espremido canal por canal, vermelho, verde e
   azul chegavam ao mesmo teto: o horizonte virava branco, e branco acima do limiar do bloom é um véu no que se recorta
   nele, o morro e as árvores de 40 m em diante. Aqui a curva mexe só no BRILHO e a cor fica como veio. Longe do sol e da
   lua o teto para logo abaixo do limiar; só os dois florescem. No fim da tarde o horizonte é laranja do lado do sol e
   lilás do outro; com chuva ou neve o azul vira cinza */
function corDoCeu(material, { CEU_TETO, CEU_ASTRO }) {
  const SAIDA = 'gl_FragColor = vec4( texColor, 1.0 );';
  if (!material.fragmentShader.includes(SAIDA)) { console.warn('[céu] o Sky do three mudou: o horizonte volta a estourar em branco'); return null; }
  const u = { uOuro: { value: 0 }, uNublado: { value: 0 } };
  Object.assign(material.uniforms, u);
  material.fragmentShader = material.fragmentShader.replace('void main() {', 'uniform float uOuro, uNublado;\nvoid main() {').replace(SAIDA, `
    // 1 no disco, metade a 1,8° dele, nada a 5°: sem bloom (celular e headset) é isto que faz o clarão
    float sol = vSunE > 0.0 ? pow( max( cosTheta, 0.0 ), 1400.0 ) : 0.0, astro = sol;
    #ifdef COM_LUA
      astro = max( astro, uNoite * smoothstep( 0.9985, 0.9995, dot( direction, uLua ) ) );
    #endif
    float lado = cosTheta * 0.5 + 0.5;
    texColor *= mix( vec3( 1.0 ), mix( vec3( 1.12, 0.90, 1.00 ), vec3( 1.50, 0.85, 0.42 ), lado * lado ), uOuro * pow( 1.0 - max( direction.y, 0.0 ), 5.0 ) );
    // a luminância é a mesma conta do limiar do bloom
    float brilho = max( dot( texColor, vec3( 0.299, 0.587, 0.114 ) ), 1e-5 ), teto = mix( ${CEU_TETO.toFixed(3)}, ${CEU_ASTRO.toFixed(3)}, astro );
    vec3 cor = mix( texColor / brilho, vec3( 0.93, 1.03, 1.05 ), uNublado * 0.75 );   // ardósia: mais azul que isto o cinza lê lilás
    cor = mix( cor, vec3( 1.07, 1.00, 0.85 ), sol );
    gl_FragColor = vec4( cor * teto * ( 1.0 - exp( -brilho / teto ) ), 1.0 );`);
  /* A NUVEM NA LUZ DO CÉU. O Sky dá à nuvem um brilho absoluto (vSunE × 2e-5, ~0,02 ao meio-dia) contra um céu cru de
     0,1 a mais de 10: ela saía de 5 a 500 vezes mais escura que o céu em volta, cinza-chumbo a quase preta conforme a
     hora. Aqui ela tem o brilho do céu atrás dela, 8 % (do lado oposto ao sol) a 40 % (do lado dele) acima, e só a cor da
     conta do three; com chuva, mais escura. A curva de baixo trata os dois do mesmo jeito */
  const NUVEM = 'cloudColor *= vSunE * 0.00002;';
  if (material.fragmentShader.includes(NUVEM)) material.fragmentShader = material.fragmentShader.replace(NUVEM, `
        float ceuAtras = max( dot( texColor, vec3( 0.299, 0.587, 0.114 ) ), 1e-5 );
        cloudColor *= ceuAtras * mix( 1.08, 1.4, sunInfluence ) * ( 1.0 - 0.3 * uNublado ) / max( dot( cloudColor, vec3( 0.299, 0.587, 0.114 ) ), 1e-3 );`);
  else console.warn('[céu] a nuvem do Sky do three mudou: ela volta a escurecer contra o céu');
  material.needsUpdate = true;
  return u;
}

export function createEnv(deps) {
  const { CFG, clamp, lerp, damp, rand, TAU, SFX, scene, camera, renderer, csm, sky, sunDir, hemiLight, ambLight, Water, Grass, Structures, _euler,
    worldSeed = 424242, coverAt = null, isCovered = null } = deps;
  // por gota/floco usa a consulta que devolve BOOLEANO (sem objeto por
  // chamada); sem ela (deps antigas/QA) cai no coverAt de sempre
  const covered = isCovered || (coverAt ? (x, y, z) => coverAt(x, y, z).covered : null);
  // gota/floco em posição coberta fica oculto (escala 0) — consulta O(1) na
  // grade de telhados, nunca raycast por gota. Fechada UMA vez, não por frame.
  const dropCovered = covered ? (x, y, z) => covered(x, y, z) : () => false;
  let camExposure = 1;      // 1 = céu aberto, 0 = coberto (suavizado)
  let camTargetExposure = 1;
  let coverAcc = 9;         // consulta de cobertura em ~7 Hz, não por frame
  const _dummy2 = new THREE.Object3D();
  let elapsed = 0;          // relógio da SESSÃO (clima do solo deriva daqui)
  let tod = 0.33;           // 0 = meia-noite, 0.5 = meio-dia (setter de QA/BR ajusta)
  let weatherOverride = null; // BR/QA: Env.weather = w manda; null = agenda do clima
  let weather = 'limpo', weatherK = 0, thunderT = 9, flashT = 0;
  let nightK = 0, dayK = 1, goldenK = 0;

  /* ESTRELAS NO DOMO — e o raio é escolhido, não arbitrário.

     O domo vivia a 1500 m e é colado na câmera todo frame, contra um `far` de
     1020: a GPU recortava quase tudo. Medido em pixels de estrela pintados:
     **46 com far 1020**, contra 1082 com far 4000 — ou seja, o céu noturno
     estava 96% vazio sem que ninguém tivesse decidido isso. E o valor piorava
     junto com qualquer encurtamento de `far`, que é justamente a maior alavanca
     de desempenho do porte VR.

     300 m cabe com folga dentro de qualquer `far` que se queira usar. O
     tamanho na tela não muda com o raio porque o material é
     `sizeAttenuation: false` — o ponto tem tamanho em PIXELS, não em metros —
     e a direção de cada estrela é a mesma, então o céu é o mesmo céu.

     `fog: false` é obrigatório junto: a névoa é linear e satura em
     `CFG.VIEW_DIST` (420 m); a 300 m o domo cairia dentro dela e as estrelas
     sairiam lavadas — trocaríamos "recortadas" por "apagadas".

     A contagem de chamadas do `Math.random` não muda: mesmo laço, mesmo
     `randomDirection()`, só o multiplicador é outro. */
  const starGeo = new THREE.BufferGeometry();
  const sp = new Float32Array(520 * 3);
  const R_ESTRELAS = 300;
  for (let i = 0; i < 520; i++) {
    const v = new THREE.Vector3().randomDirection();
    if (v.y < 0.06) v.y = Math.abs(v.y) + 0.08;
    sp[i * 3] = v.x * R_ESTRELAS; sp[i * 3 + 1] = v.y * R_ESTRELAS; sp[i * 3 + 2] = v.z * R_ESTRELAS;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(coresDasEstrelas(520), 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
    color: 0xffffff, vertexColors: true, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0,
    depthWrite: false, fog: false }));
  stars.frustumCulled = false;
  scene.add(stars);

  // chuva: hastes instanciadas que acompanham a câmera
  const RN = 450;
  const rainMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.015, 0.85, 0.015),
    new THREE.MeshBasicMaterial({ color: 0x9fc2e8, transparent: true, opacity: 0.42, depthWrite: false }), RN);
  rainMesh.visible = false; rainMesh.frustumCulled = false;
  rainMesh.name = 'rainFx'; // QA localiza por nome
  scene.add(rainMesh);
  const rainP = [];
  for (let i = 0; i < RN; i++) rainP.push({ x: rand(-22, 22), y: rand(0, 26), z: rand(-22, 22) });
  // neve: flocos hexagonais derivando (billboard — quad girando ficava "riscado")
  const SN = 350;
  const snowMesh = new THREE.InstancedMesh(new THREE.CircleGeometry(0.055, 6),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }), SN);
  snowMesh.visible = false; snowMesh.frustumCulled = false;
  snowMesh.name = 'snowFx';
  scene.add(snowMesh);
  const snowP = [];
  for (let i = 0; i < SN; i++) snowP.push({ x: rand(-20, 20), y: rand(0, 18), z: rand(-20, 20), ph: rand(TAU) });

  const FOG_DAY = new THREE.Color(0xb9d1e4), FOG_NIGHT = new THREE.Color(0x1b2c49), FOG_RAIN = new THREE.Color(0x76828e);
  const SUN_DAY = new THREE.Color(0xffe7c0), HEMI_DAY = new THREE.Color(0xa9cdf2), HEMI_NIGHT = new THREE.Color(0x4468ad);
  const COR_LUA = new THREE.Color(...LUAR.corLua);
  const AGUA_FUNDA = Water.uniforms.uDeep.value.clone(), AGUA_RASA = Water.uniforms.uShallow.value.clone();
  const dirLua = new THREE.Vector3(...DIR_LUA), noite = ceuDaNoite(THREE, sky.material);
  if (noite) sky.material.defines = { ...sky.material.defines, COM_LUA: '' };
  const ceu = corDoCeu(sky.material, CFG);
  const _f = new THREE.Color(), _sd2 = new THREE.Vector3();

  const COL_GOLD_SUN = new THREE.Color(0xffa050);   // sol dourado do fim de tarde
  const COL_GOLD_FOG = new THREE.Color(0xf0a988);   // horizonte pêssego
  /* o lago espelha o céu de cima do horizonte: com a cor da névoa, em todo tempo a mesma, a água lia asfalto molhado.
     A cor é uma só para a volta toda, então no entardecer ela é malva, que serve do lado do sol e do lado do azul */
  const LAGO_DIA = new THREE.Color(0.32, 0.66, 1.04), LAGO_CHUVA = new THREE.Color(0.57, 0.63, 0.645), LAGO_OURO = new THREE.Color(0.80, 0.52, 0.60);
  const COL_GOLD_GRASS = new THREE.Color(0xffc07a); // luz quente na grama (verde fica verde)

  function update(dt, t) {
    elapsed += dt;
    // dia passa devagar, noite passa rápido (curva única do js/climate.js)
    tod = todStep(tod, dt);
    goldenK = goldenHourK(tod);
    const ang = (tod - 0.25) * TAU; // nascer do sol ~6h
    const elevDeg = Math.sin(ang) * 58;
    // nasce atrás do Morro do Vagalume e se põe de frente para a fachada dele
    const azimDeg = 205 - Math.cos(ang) * 55;
    dayK = clamp((elevDeg + 4) / 14, 0, 1);
    nightK = 1 - dayK;
    const gk = goldenK * dayK; // golden hour só enquanto há sol
    // sol em movimento: céu, CSM, grama e água acompanham. A LUZ não desce de 2° (sombra sem fim); o sol DESENHADO
    // desce: parado a 2° o clarão dele ficava aceso no horizonte a noite inteira
    _sd2.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - Math.max(elevDeg, 2)), THREE.MathUtils.degToRad(azimDeg));
    sunDir.copy(_sd2);
    sky.material.uniforms.sunPosition.value.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - Math.max(elevDeg, -3)), THREE.MathUtils.degToRad(azimDeg));
    // de noite as mesmas luzes são a lua; a direção troca com a intensidade em zero
    const lk = luaK(elevDeg), nublado = 1 - weatherK * 0.55, luz = lk > 0 ? dirLua : _sd2;
    if (elevDeg > -2 || lk > 0) csm.lightDirection.copy(luz).negate().normalize();
    // a cor dourada tem metade do brilho da branca: na hora dela o sol compensa e a sombra aprofunda
    for (const l of csm.lights) l.intensity = (1.8 * dayK * (1 + gk * 0.45) + LUAR.lua * lk) * nublado;
    const sombra = 1 - gk * 0.25;
    hemiLight.intensity = lerp(LUAR.hemi, 0.51, dayK) * sombra;
    hemiLight.color.copy(HEMI_DAY).lerp(HEMI_NIGHT, nightK);
    ambLight.intensity = lerp(LUAR.ambiente, 0.21, dayK) * sombra;
    // exposição CONTROLADA: golden hour soma no máx +0.02 (nada estoura)
    renderer.toneMappingExposure = lerp(LUAR.exposicao, CFG.EXPOSURE, dayK) + gk * 0.02;
    scene.environmentIntensity = lerp(LUAR.reflexo, 0.43, dayK);
    const u = sky.material.uniforms;
    // fim de tarde: céu quente (sol baixo + rayleigh/mie extras dão o
    // gradiente pêssego/rosa/lilás do horizonte — referência Vice City)
    u.rayleigh.value = lerp(0.55, 1.15, dayK) + gk * 2.6;
    u.mieCoefficient.value = 0.0008 + weatherK * 0.0035 + gk * 0.007;
    if (ceu) { ceu.uOuro.value = gk; ceu.uNublado.value = weatherK * (0.32 + 0.68 * dayK); }
    scene.userData.noite = nightK;       // js/bonecos.js: o visor aceso não pode delatar no escuro
    if (noite) { noite.uNoite.value = nightK; noite.uLimpo.value = 1 - weatherK; }
    if (u.cloudCoverage) u.cloudCoverage.value = 0.38 + weatherK * 0.45;
    _f.copy(FOG_DAY).lerp(FOG_NIGHT, nightK).lerp(FOG_RAIN, weatherK * 0.7 * dayK).lerp(COL_GOLD_FOG, gk * 0.6);
    scene.fog.color.copy(_f);
    scene.fog.near = CFG.VIEW_DIST * (0.5 - weatherK * 0.28); // golden NÃO encobre o mapa
    stars.material.opacity = nightK * (1 - weatherK);
    stars.position.copy(camera.position);
    Grass.material.uniforms.uSunDir.value.copy(luz);
    // grama recebe LUZ quente — os verdes continuam vivos e reconhecíveis
    Grass.material.uniforms.uSunColor.value.copy(SUN_DAY).lerp(COL_GOLD_GRASS, gk * 0.6).multiplyScalar(0.22 + dayK * 0.92);
    if (lk > 0) Grass.material.uniforms.uSunColor.value.copy(COR_LUA).multiplyScalar(LUAR.lua * 0.95 * lk * nublado);
    Grass.material.uniforms.uSkyColor.value.copy(HEMI_DAY).lerp(HEMI_NIGHT, nightK);
    Grass.material.uniforms.uWind.value = CFG.WIND_STRENGTH + weatherK * 0.5;
    Water.uniforms.uSunDir.value.copy(luz);
    // a cor da água não recebe luz: de noite ela tem de escurecer junto com o resto
    Water.uniforms.uDeep.value.copy(AGUA_FUNDA).multiplyScalar(lerp(0.3, 1, dayK));
    Water.uniforms.uShallow.value.copy(AGUA_RASA).multiplyScalar(lerp(0.3, 1, dayK));
    Water.uniforms.uSky.value.copy(LAGO_DIA).lerp(LAGO_CHUVA, weatherK * 0.75).lerp(LAGO_OURO, gk * (0.9 - 0.5 * weatherK)).lerp(FOG_NIGHT, nightK);
    // janelas começam a acender no fim da tarde e seguem acesas à noite
    Structures.cityMat.emissiveIntensity = 0.12 + nightK * 1.6 + gk * 0.5;
    // sol dourado/alaranjado no golden hour (fora dele: branco original)
    for (const l of csm.lights) l.color.setRGB(1, 1, 1).lerp(COL_GOLD_SUN, gk * 0.85).lerp(COR_LUA, lk > 0 ? 1 : 0);

    // clima: agenda determinística (seed+tempo) do js/climate.js; override
    // (BR/QA) manda quando setado. A transição continua suavizada aqui.
    weather = weatherOverride !== null ? weatherOverride
      : weatherAt(worldSeed, elapsed).type;
    weatherK = damp(weatherK, weather === 'limpo' ? 0 : 1, 0.4, dt);
    // exposição ao céu: dentro de prédio/torre/nave a chuva some e abafa.
    // Consulta barata (grade de telhados) em ~7 Hz + transição suave.
    coverAcc += dt;
    if (covered && coverAcc > 0.15) {
      coverAcc = 0;
      camTargetExposure = covered(camera.position.x, camera.position.y, camera.position.z) ? 0 : 1;
    }
    camExposure = damp(camExposure, camTargetExposure, 4, dt);
    // vento compartilhado: grama, chuva e neve seguem a MESMA direção
    const wind = windAt(worldSeed, elapsed);
    SFX.setRain({ intensity: weather === 'chuva' ? weatherK : 0, exposure: camExposure, wind: wind.strength });
    Grass.material.uniforms.uWindDir.value.set(wind.dirX, wind.dirZ);
    if (weather === 'chuva' && weatherK > 0.75) {
      thunderT -= dt;
      // trovão raro e distante: clima normal não é jump scare
      if (thunderT <= 0) { thunderT = rand(18, 40); SFX.thunder(); flashT = 0.13; }
    }
    flashT = Math.max(0, flashT - dt);
    if (flashT > 0) hemiLight.intensity += 2.8 * camExposure; // relâmpago não pisca dentro de casa

    const cp = camera.position;
    // malha de chuva SEMPRE ativa quando chove: quem esconde gota é a
    // POSIÇÃO dela (coberta ⇒ escala 0), não a exposição da câmera —
    // pela porta/janela a chuva de fora continua visível. camExposure
    // segue mandando só em som, relâmpago e transição (acima).
    const showRain = weather === 'chuva' && weatherK > 0.04;
    rainMesh.visible = showRain;
    rainMesh.material.opacity = 0.42;
    if (showRain) {
      rainMesh.count = Math.max(1, Math.floor(RN * weatherK));
      // inclinação segue o VENTO compartilhado (mesma direção da grama) — é
      // IGUAL nas 450 hastes, então entra no dummy UMA vez por frame. Setar
      // rotation dispara quaternion.setFromEuler; por gota isso sozinho era
      // o maior item de CPU do three no perfil.
      _dummy2.rotation.set(wind.dirZ * 0.09, 0, -wind.dirX * 0.09);
      for (let i = 0; i < rainMesh.count; i++) {
        const p = rainP[i];
        p.y -= (34 + (p.spd || 0)) * dt;
        if (p.y < -2) {
          p.y = 24; p.x = rand(-22, 22); p.z = rand(-22, 22);
          p.spd = rand(0, 7); p.len = rand(0.7, 1.25); // hastes variadas, nada de "macarrão" idêntico
        }
        // classificação POR FRAME e por gota: consulta O(1) na grade de
        // telhados (~450/frame), zero raycast; pega gota que ATRAVESSA teto
        const hidden = dropCovered(cp.x + p.x, cp.y + p.y - 8 - 0.425 * (p.len || 1), cp.z + p.z);
        _dummy2.position.set(cp.x + p.x, cp.y + p.y - 8, cp.z + p.z);
        _dummy2.scale.set(1, hidden ? 0 : (p.len || 1), 1);
        _dummy2.updateMatrix();
        rainMesh.setMatrixAt(i, _dummy2.matrix);
      }
      rainMesh.instanceMatrix.needsUpdate = true;
    }
    const showSnow = weather === 'neve' && weatherK > 0.04;
    snowMesh.visible = showSnow;
    if (showSnow) {
      // flocos sempre de frente pra câmera: girar no yaw deixava o quad de lado (invisível/riscado)
      _euler.setFromQuaternion(camera.quaternion);
      const camYaw = _euler.y;
      snowMesh.count = Math.max(1, Math.floor(SN * weatherK));
      for (let i = 0; i < snowMesh.count; i++) {
        const p = snowP[i];
        p.y -= 2.6 * dt; p.ph += dt;
        if (p.y < -2) {
          p.y = 16; p.x = rand(-20, 20); p.z = rand(-20, 20);
        }
        // mesma posição FINAL do floco (deriva + vento) — classificar em
        // outra coordenada deixaria floco "nevando" dentro de teto
        const hidden = dropCovered(
          cp.x + p.x + Math.sin(p.ph) * 0.9 + wind.dirX * p.ph * 0.02,
          cp.y + p.y - 6,
          cp.z + p.z + Math.cos(p.ph * 0.8) * 0.9 + wind.dirZ * p.ph * 0.02);
        _dummy2.position.set(
          cp.x + p.x + Math.sin(p.ph) * 0.9 + wind.dirX * p.ph * 0.02,
          cp.y + p.y - 6,
          cp.z + p.z + Math.cos(p.ph * 0.8) * 0.9 + wind.dirZ * p.ph * 0.02);
        _dummy2.rotation.set(0, camYaw, p.ph); // encara a câmera, rodopia no próprio plano
        _dummy2.scale.setScalar(hidden ? 0 : 1);
        _dummy2.updateMatrix();
        snowMesh.setMatrixAt(i, _dummy2.matrix);
      }
      snowMesh.instanceMatrix.needsUpdate = true;
    }
  }
  return {
    update,
    get nightK() { return nightK; },
    get goldenK() { return goldenK; },
    get camExposure() { return camExposure; },
    get tod() { return tod; }, set tod(v) { tod = v; },
    // setter = override (BR sincronizado / QA); null volta pra agenda do clima
    get weather() { return weather; }, set weather(w) { weatherOverride = w; weather = w === null ? weather : w; },
    get weatherK() { return weatherK; },
  };
}
