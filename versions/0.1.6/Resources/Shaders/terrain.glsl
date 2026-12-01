--Vert
#version 330 core
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec4 aNormal;
layout(location = 2) in vec4 aWeights0;
layout(location = 3) in vec4 aWeights1;

uniform mat4 model;
uniform float fogScale = 1.0;

out vec3 vWorldPosition;
out vec3 vNormal;
out vec4 vWeights0;
out vec4 vWeights1;
out float vFog;

#define FOG_LN2 1.44269504

float fogFac(vec3 p, float k)
{
    float d2 = dot(p - CAMERA_POS, p - CAMERA_POS);
    return exp2(-FOG_DENSITY * k * k * d2 * FOG_LN2);
}

void main()
{
    vec4 world = vec4(aPosition, 1.0) * model;
    gl_Position = world * VIEW * PROJECTION;
    vWorldPosition = world.xyz;
    vNormal = aNormal.xyz;
    vWeights0 = aWeights0;
    vWeights1 = aWeights1;
    vFog = fogFac(world.xyz, fogScale);
}

--Frag
#version 330 core
#include "includes/lighting.fs"
#include "includes/gbuffer.glsl"
#include "includes/fogOfWar.glsl"

#define MAX_LAYERS 8

uniform sampler2DArray layers;
uniform sampler2D detailMap;
uniform int layerCount = 1;
uniform vec4 layerParams[MAX_LAYERS];
uniform vec4 color = vec4(1.0);
uniform float hemisphere = 0.35;
uniform float specularStrength = 0.04;
uniform float detailScale = 0.16;
uniform float macroScale = 0.0025;
uniform float macroStrength = 0.2;
uniform float farTileScale = 0.23;
uniform vec2 farBlend = vec2(40.0, 220.0);

in vec3 vWorldPosition;
in vec3 vNormal;
in vec4 vWeights0;
in vec4 vWeights1;
in float vFog;

layout(location = 0) out vec4 finalColor;

vec4 sampleProjected(int layer, vec2 uv, vec2 gx, vec2 gy)
{
    return textureGrad(layers, vec3(uv, float(layer)), gx, gy);
}

vec4 sampleLayer(int layer, vec3 p, vec3 dpdx, vec3 dpdy, vec3 blend, float scale)
{
    if (layerParams[layer].y > 0.5)
    {
        return sampleProjected(layer, p.zy * scale, dpdx.zy * scale, dpdy.zy * scale) * blend.x
             + sampleProjected(layer, p.xz * scale, dpdx.xz * scale, dpdy.xz * scale) * blend.y
             + sampleProjected(layer, p.xy * scale, dpdx.xy * scale, dpdy.xy * scale) * blend.z;
    }
    return sampleProjected(layer, p.xz * scale, dpdx.xz * scale, dpdy.xz * scale);
}

vec3 sunLight(vec3 N, vec3 V, vec3 base)
{
    vec3 sum = vec3(0.0);
    for (int i = 0; i < lightsCount.dir; ++i)
    {
        float I = dirLights[i].intensity;
        vec3 L = normalize(-dirLights[i].direction);
        float diff = max(dot(N, L), 0.0);
        float spec = pow(max(dot(N, normalize(L + V)), 0.0), 32.0) * specularStrength;
        sum += (dirLights[i].diffuse * diff * base + dirLights[i].specular * spec * diff) * I;
    }
    return sum;
}

void main()
{
    vec3 p = vWorldPosition;
    vec3 N = normalize(vNormal);
    vec3 toCamera = CAMERA_POS - p;
    float dist = length(toCamera);
    vec3 V = toCamera / max(dist, 0.0001);
    vec3 dpdx = dFdx(p);
    vec3 dpdy = dFdy(p);
    float far = smoothstep(farBlend.x, farBlend.y, dist);

    vec3 blend = pow(abs(N), vec3(4.0));
    blend /= max(blend.x + blend.y + blend.z, 0.0001);

    float weights[MAX_LAYERS];
    weights[0] = vWeights0.x; weights[1] = vWeights0.y; weights[2] = vWeights0.z; weights[3] = vWeights0.w;
    weights[4] = vWeights1.x; weights[5] = vWeights1.y; weights[6] = vWeights1.z; weights[7] = vWeights1.w;

    vec4 samples[MAX_LAYERS];
    float best = 0.0;
    for (int i = 0; i < MAX_LAYERS; ++i)
    {
        samples[i] = vec4(0.0);
        if (i >= layerCount || weights[i] < 0.004) continue;
        float scale = layerParams[i].x;
        vec4 nearSample = sampleLayer(i, p, dpdx, dpdy, blend, scale);
        vec4 farSample = sampleLayer(i, p, dpdx, dpdy, blend, scale * farTileScale);
        samples[i] = mix(nearSample, farSample, 0.1 + far * 0.6);
        best = max(best, weights[i] + samples[i].a * layerParams[i].z);
    }

    vec3 albedo = vec3(0.0);
    float total = 0.0;
    float detailStrength = 0.0;
    for (int i = 0; i < MAX_LAYERS; ++i)
    {
        if (i >= layerCount || weights[i] < 0.004) continue;
        float w = max(weights[i] + samples[i].a * layerParams[i].z - best + 0.45, 0.0) * weights[i];
        albedo += samples[i].rgb * w;
        detailStrength += layerParams[i].w * w;
        total += w;
    }
    albedo /= max(total, 0.0001);
    detailStrength /= max(total, 0.0001);

    float macroA = texture(detailMap, p.xz * macroScale).a;
    float macroB = texture(detailMap, p.xz * macroScale * 0.31 + vec2(0.37, 0.71)).a;
    albedo *= 1.0 + (macroA - 0.5) * 2.0 * macroStrength;
    albedo *= mix(vec3(0.96, 1.0, 1.04), vec3(1.05, 1.0, 0.92), macroB);
    albedo = pow(clamp(albedo, 0.0, 1.0), vec3(2.2)) * color.rgb;

    vec2 bump = texture(detailMap, p.xz * detailScale).rg * 2.0 - 1.0;
    N = normalize(N + vec3(bump.x, 0.0, bump.y) * detailStrength * 0.45 * (1.0 - far));

    float sky = mix(1.0 - hemisphere, 1.0, N.y * 0.5 + 0.5);
    vec3 lit = liftLight(AMBIENT) * sky * albedo
             + sunLight(N, V, albedo)
             + accumulatePointLights(N, V, p, albedo)
             + accumulateSpotLights(N, V, p, albedo);

    finalColor = fogMix(vec4(lit, 1.0), vFog, FOG);
    finalColor.rgb = applyFogOfWar(finalColor.rgb, p);
    writeGBuffer(N * mat3(VIEW), GBUFFER_MASK_WORLD);
}
