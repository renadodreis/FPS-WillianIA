/* ================================================================
   MULTIVIEW: UM COMANDO DESENHA OS DOIS OLHOS.

   O limite do Quest é o processador mandando desenhar, e o three manda cada
   objeto duas vezes. `OVR_multiview2` (no navegador do Quest também com o nome
   antigo, `OCULUS_multiview`) desenha nas duas camadas de uma textura-array com
   um comando só. O `WebGLRenderer` não tem isso (três PRs fechados sem entrar:
   #24048, #27453, #34147), então este módulo é um REMENDO DE TEXTO sobre o
   `three.module.js` instalado, aplicado pelo servidor na hora de servir, só para
   quem abre a página com `?multiview=1`. node_modules não é tocado e, sem a
   chave, o arquivo servido é o original.

   A CONTA, e por que ela é menor que a dos PRs. Eles põem em par as matrizes
   de vista, de modelo-vista e de normal, por objeto, e esquecem as luzes, que o
   three guarda no espaço da câmera. Aqui o espaço da câmera é UM: o do olho
   esquerdo. Vista, modelo-vista, normal, luzes, névoa e cascatas são as dele, e
   a diferença entre os olhos vai inteira na projeção:

     projecao[ olho ] = P(olho) · V(olho) · V(esquerdo)⁻¹

   É a mesma posição na tela, por álgebra. O que depende de ONDE está o olho é a
   direção da vista (brilho): `cameraPosition` vira par, e
   `normalize( vViewPosition )` recebe o desvio do olho. Shader NOSSO que tira
   direção de `modelViewMatrix` tem de descontar o desvio por conta própria, sob
   `#ifdef DOIS_OLHOS` (a vinheta, js/xr/xrcomfort.js): `modelViewMatrix` é a do
   olho esquerdo nos dois. Os olhos são tomados como PARALELOS, que é o caso do
   Quest: com olhos convergentes faltaria também a rotação.

   ENVIO DE TEXTURA NO MEIO DO DESENHO É PROIBIDO: no framebuffer multiamostrado
   implícito ele encerra o passe e joga fora a profundidade
   (KhronosGroup/WebGL#2912). Ossos e texturas de material novo sobem ANTES do
   passe; o que ainda aparecer no meio espera o fim do quadro.

   Cada troca tem de achar a âncora exatamente UMA vez. Se o three mudar, o
   remendo se recusa inteiro e o servidor entrega o original: meio remendo seria
   tela preta dentro do headset.
   ================================================================ */

/* roda DENTRO do three.module.js: só usa o que recebe */
const GLSL_DOS_OLHOS = `
/* [multiview] o texto final do shader, com projeção e posição do olho em par */
function paraOsDoisOlhos( glsl, vertice ) {

	glsl = glsl.replace( '#version 300 es\\n', '#version 300 es\\n#extension GL_OVR_multiview2 : require\\n#define DOIS_OLHOS\\n' );

	if ( vertice ) glsl = glsl.replace( '#define attribute in\\n', 'layout(num_views = 2) in;\\n#define attribute in\\n' );

	return glsl
		.replace( 'uniform mat4 projectionMatrix;', 'uniform mat4 projecaoDosOlhos[ 2 ];\\n#define projectionMatrix projecaoDosOlhos[ gl_ViewID_OVR ]' )
		.replace( 'uniform vec3 cameraPosition;', 'uniform vec3 lugarDosOlhos[ 2 ];\\nuniform vec3 desvioDosOlhos[ 2 ];\\n#define cameraPosition lugarDosOlhos[ gl_ViewID_OVR ]' )
		.replace( /normalize\\( vViewPosition \\)/g, 'normalize( vViewPosition + desvioDosOlhos[ gl_ViewID_OVR ] )' );

}

`;

const NO_RENDERIZADOR = `
		// [multiview] as três coisas que mudam de um olho para o outro
		const _projecaoDosOlhos = [ new Matrix4(), new Matrix4() ];
		const _lugarDosOlhos = [ new Vector3(), new Vector3() ];
		const _desvioDosOlhos = [ new Vector3(), new Vector3() ];

		// sem alvo e com a sessão no ar é o compile() de quem aquece shader: vale o alvo da sessão
		function alvoDosDoisOlhos() {

			return _currentRenderTarget === null ? ( xr.isPresenting === true && xr.doisOlhos === true ) : _currentRenderTarget.doisOlhos === true;

		}

		this.alvoDosDoisOlhos = alvoDosDoisOlhos;

		this.podeDoisOlhos = function ( multiamostrado ) {

			const ext = extensions.get( 'OVR_multiview2' ) || extensions.get( 'OCULUS_multiview' );
			return !! ext && ( multiamostrado !== true || typeof ext.framebufferTextureMultisampleMultiviewOVR === 'function' );

		};

		this.ligarDoisOlhos = function ( renderTarget, cor, profundidade ) {

			const ext = extensions.get( 'OVR_multiview2' ) || extensions.get( 'OCULUS_multiview' );
			const p = properties.get( renderTarget );
			if ( p.__webglFramebuffer === undefined ) p.__webglFramebuffer = _gl.createFramebuffer();
			p.__useDefaultFramebuffer = false; // quem cuida deste framebuffer somos nós
			state.bindFramebuffer( _gl.FRAMEBUFFER, p.__webglFramebuffer );

			// a cor muda a cada quadro (fila de imagens do compositor)
			for ( const [ onde, textura ] of [[ _gl.COLOR_ATTACHMENT0, cor ], [ _gl.DEPTH_ATTACHMENT, profundidade ]] ) {

				if ( renderTarget.amostrasPorOlho > 0 ) ext.framebufferTextureMultisampleMultiviewOVR( _gl.FRAMEBUFFER, onde, textura, 0, renderTarget.amostrasPorOlho, 0, 2 );
				else ext.framebufferTextureMultiviewOVR( _gl.FRAMEBUFFER, onde, textura, 0, 0, 2 );

			}

		};

		function subirAntesDoPasse( lista ) {

			for ( let i = 0, l = lista.length; i < l; i ++ ) {

				const { object, material } = lista[ i ];

				if ( object.isSkinnedMesh && object.skeleton ) {

					if ( object.skeleton.boneTexture === null ) object.skeleton.computeBoneTexture();
					textures.subirSePreciso( object.skeleton.boneTexture );

				}

				if ( properties.get( material ).__version === material.version ) continue; // já desenhado: as texturas dele estão lá

				for ( const k in material ) if ( material[ k ] && material[ k ].isTexture ) textures.subirSePreciso( material[ k ] );
				for ( const k in material.uniforms ) {

					const v = material.uniforms[ k ] && material.uniforms[ k ].value;
					if ( v && v.isTexture ) textures.subirSePreciso( v );

				}

			}

		}

		function desenharDoisOlhos( lista, scene, camera ) {

			const [ esq, dir ] = camera.cameras;

			_projecaoDosOlhos[ 0 ].copy( esq.projectionMatrix );
			_projecaoDosOlhos[ 1 ].multiplyMatrices( dir.matrixWorldInverse, esq.matrixWorld ).premultiply( dir.projectionMatrix );
			_lugarDosOlhos[ 0 ].setFromMatrixPosition( esq.matrixWorld );
			_lugarDosOlhos[ 1 ].setFromMatrixPosition( dir.matrixWorld );
			_desvioDosOlhos[ 1 ].copy( _lugarDosOlhos[ 1 ] ).applyMatrix4( esq.matrixWorldInverse );

			subirAntesDoPasse( lista.opaque );
			subirAntesDoPasse( lista.transmissive );
			subirAntesDoPasse( lista.transparent );

			// a transmissão guarda a imagem de UM olho; o jogo não usa
			if ( lista.transmissive.length > 0 ) renderTransmissionPass( lista.opaque, lista.transmissive, scene, esq );

			if ( _renderBackground ) background.render( scene );

			textures.segurarEnvios( true );
			renderScene( lista, scene, esq, esq.viewport );

			// profundidade que o compositor não lê não precisa sair do tile
			if ( _currentRenderTarget.resolveDepthBuffer === false ) _gl.invalidateFramebuffer( _gl.FRAMEBUFFER, [ _gl.DEPTH_ATTACHMENT ] );
			textures.segurarEnvios( false );

		}

`;

const NAS_TEXTURAS = `
	// [multiview] envio que apareceria no meio do passe espera o fim dele
	let _segurando = false;
	const _esperando = new Set();

	function segurar( tipo, textureProperties, texture, slot ) {

		if ( _segurando === false ) return false;
		_esperando.add( texture );
		state.bindTexture( tipo, textureProperties.__webglTexture, _gl.TEXTURE0 + slot );
		return true;

	}

	function subirSePreciso( texture ) {

		if ( texture.isRenderTargetTexture || texture.isExternalTexture || texture.isVideoTexture || ! ( texture.version > 0 ) || properties.get( texture ).__version === texture.version ) return;
		if ( texture.isCubeTexture ) setTextureCube( texture, 0 );
		else if ( texture.isDataArrayTexture || texture.isCompressedArrayTexture ) setTexture2DArray( texture, 0 );
		else if ( texture.isData3DTexture ) setTexture3D( texture, 0 );
		else setTexture2D( texture, 0 );

	}

	function segurarEnvios( sim ) {

		_segurando = sim;
		if ( sim || _esperando.size === 0 ) return;
		const lista = [ ..._esperando ];
		_esperando.clear();
		for ( const t of lista ) subirSePreciso( t );

	}

	this.subirSePreciso = subirSePreciso;
	this.segurarEnvios = segurarEnvios;

`;

/* [âncora no arquivo do three, o que entra no lugar] */
const TROCAS = [
  // ---- programa
  ['function WebGLProgram( renderer, cacheKey, parameters, bindingStates ) {', m => GLSL_DOS_OLHOS + m],
  ['const vertexGlsl = versionString + prefixVertex + vertexShader;', () => `let vertexGlsl = versionString + prefixVertex + vertexShader;
	let fragmentGlsl = versionString + prefixFragment + fragmentShader;
	if ( parameters.doisOlhos ) {

		vertexGlsl = paraOsDoisOlhos( vertexGlsl, true );
		fragmentGlsl = paraOsDoisOlhos( fragmentGlsl, false );

	}`],
  ['	const fragmentGlsl = versionString + prefixFragment + fragmentShader;\n', () => ''],
  ['			isRawShaderMaterial: material.isRawShaderMaterial === true,\n', m => `${m}			doisOlhos: renderer.alvoDosDoisOlhos(),\n`],
  ['		array.push( parameters.precision );\n', m => `${m}		array.push( parameters.doisOlhos );\n`],
  // ---- renderizador
  ['		const _scratchFrameBuffer = _gl.createFramebuffer();\n', m => m + NO_RENDERIZADOR],
  ['				if ( camera.isArrayCamera ) {\n', () => `				if ( camera.isArrayCamera && _currentRenderTarget !== null && _currentRenderTarget.doisOlhos === true ) {

					desenharDoisOlhos( currentRenderList, scene, camera );

				} else if ( camera.isArrayCamera ) {\n`],
  ['				} else if ( materialProperties.outputColorSpace !== colorSpace ) {\n', m => `				} else if ( materialProperties.doisOlhos !== alvoDosDoisOlhos() ) {

					needsProgramChange = true;

${m}`],
  ['			materialProperties.outputColorSpace = parameters.outputColorSpace;\n', m => `${m}			materialProperties.doisOlhos = parameters.doisOlhos;\n`],
  ["				p_uniforms.setValue( _gl, 'viewMatrix', camera.matrixWorldInverse );\n", m => `${m}
				if ( materialProperties.doisOlhos === true ) {

					p_uniforms.setValue( _gl, 'projecaoDosOlhos', _projecaoDosOlhos );
					p_uniforms.setValue( _gl, 'lugarDosOlhos', _lugarDosOlhos );
					p_uniforms.setValue( _gl, 'desvioDosOlhos', _desvioDosOlhos );

				}\n`],
  // ---- texturas
  ['	function setTexture2D( texture, slot ) {\n', m => NAS_TEXTURAS + m],
  [`		if ( texture.isData3DTexture ) textureType = _gl.TEXTURE_3D;

		const forceUpload = initTexture( textureProperties, texture );
`, m => m.replace('\n\n', '\n\n		if ( segurar( textureType, textureProperties, texture, slot ) ) return;\n\n')],
  ['		if ( texture.image.length !== 6 ) return;\n', m => `${m}		if ( segurar( _gl.TEXTURE_CUBE_MAP, textureProperties, texture, slot ) ) return;\n`],
  // ---- sessão
  ['					glProjLayer = glBinding.createProjectionLayer( projectionlayerInit );\n', () => `					/* [multiview] camada em textura-array, uma por olho. Sem a extensão, ou
					   recusada pelo navegador, segue a camada lado a lado de sempre. */
					scope.doisOlhos = scope.multiview !== false && attributes.stencil !== true && attributes.depth === true && renderer.podeDoisOlhos( attributes.antialias );

					if ( scope.doisOlhos ) {

						try {

							glProjLayer = glBinding.createProjectionLayer( { ...projectionlayerInit, textureType: 'texture-array' } );

						} catch ( e ) {

							warn( 'WebXRManager: multiview recusado, seguindo em dois passes.', e );
							scope.doisOlhos = false;

						}

					}

					if ( scope.doisOlhos === false ) glProjLayer = glBinding.createProjectionLayer( projectionlayerInit );\n`],
  ['				newRenderTarget.isXRRenderTarget = true; // TODO Remove this when possible, see #23278\n', m => `${m}
				if ( glProjLayer !== null && scope.doisOlhos === true ) {

					newRenderTarget.doisOlhos = true;
					newRenderTarget.amostrasPorOlho = newRenderTarget.samples;
					newRenderTarget.samples = 0; // o resolve é do driver, não do three

				}\n`],
  [`							renderer.setRenderTargetTextures(
								newRenderTarget,
								glSubImage.colorTexture,
								glSubImage.depthStencilTexture );
`, m => `							if ( newRenderTarget.doisOlhos === true ) renderer.ligarDoisOlhos( newRenderTarget, glSubImage.colorTexture, glSubImage.depthStencilTexture );
							else ${m.trimStart()}`],
  ['			scope.isPresenting = false;\n\n			renderer.setPixelRatio( currentPixelRatio );\n', m => `			scope.doisOlhos = false;\n${m}`],
];

/* Devolve o three remendado, ou lança dizendo qual âncora não casou. */
export function remendarThree(fonte) {
  let texto = fonte;
  for (const [ancora, por] of TROCAS) {
    const partes = texto.split(ancora);
    if (partes.length !== 2) throw new Error(`multiview: âncora achada ${partes.length - 1}× no three: ${ancora.trim().split('\n')[0]}`);
    texto = partes[0] + por(ancora) + partes[1];
  }
  return texto;
}
