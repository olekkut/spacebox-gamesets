--Vert
#version 330 core


layout(location = 0) in vec3 vertexPosition;
layout(location = 1) in vec3 vertexNormal;
layout(location = 2) in vec2 vertexTexCoords;

uniform mat4 model;
uniform mat3 normalMatrix;
uniform mat4 view;
uniform mat4 projection;

out vec3 worldNormal;
out vec3 viewNormal;
out vec3 worldPosition;
out vec2 texCoords;
out float fogFactor;

#define FOG_LN2 1.44269504

float fogFac(vec3 p, float k, float density)
{
    float d2   = dot(p - CAMERA_POS, p - CAMERA_POS);   
    float kd2  = k * k * d2;                            
    return exp2(-(density) * kd2 * FOG_LN2);       
}

void main()
{
    vec4 posWorld = vec4(vertexPosition, 1.0) * model;
    gl_Position   = posWorld * view * projection;
    worldPosition = posWorld.xyz;
    worldNormal   = normalMatrix * vertexNormal;
    viewNormal    = vertexNormal * normalMatrix * mat3(VIEW);
    texCoords     = vertexTexCoords;
    fogFactor     = fogFac(posWorld.xyz, 1.0, FOG_DENSITY);
}

--Frag
#version 330 core
#include "includes/lighting.fs"
#include "includes/gbuffer.glsl"


uniform vec4 color = vec4(1,1,1,1);
uniform vec3 extraLight = vec3(0.0);
uniform float ambientScale = 1.0;

in vec3 worldPosition;
in vec3 worldNormal;
in vec3 viewNormal;
in vec2 texCoords;
in float fogFactor;

layout(location = 0) out vec4 finalColor;

uniform sampler2D texture0;
uniform vec2 alphaRange = vec2(0.1, 2.0);


void main()
{
    transparencyClip();
    vec4 textureColor = texture(texture0, texCoords);
    if(textureColor.a < alphaRange.x || textureColor.a >= alphaRange.y) discard;
    if (transparencyDepthOnly()) return;

    vec3 N = normalize(worldNormal);
    vec3 V = normalize(CAMERA_POS - worldPosition);
    vec3 baseColor = textureColor.rgb;
   
    vec3 lighting =
          liftLight(AMBIENT * ambientScale + extraLight) +
          accumulateDirLights (N, V, baseColor) * ambientScale +
          accumulatePointLights(N, V, worldPosition, baseColor) +
          accumulateSpotLights(N, V, worldPosition, baseColor);

    vec4 shaded = vec4(baseColor * color.rgb * lighting, textureColor.a * color.a);

    shaded = fogMix(shaded, fogFactor, FOG);

    if (transparencyAccumulating())
    {
        transparencyAccumulate(shaded, length(CAMERA_POS - worldPosition), finalColor, gNormal);
        return;
    }
    
    finalColor  = shaded;
    writeGBuffer(viewNormal, GBUFFER_MASK_WORLD);
}
