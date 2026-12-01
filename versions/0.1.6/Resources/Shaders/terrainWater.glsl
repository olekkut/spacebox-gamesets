--Vert
#version 330 core
layout(location = 0) in vec3 aPosition;

uniform mat4 model;

out vec3 vWorldPosition;

void main()
{
    vec4 world = vec4(aPosition, 1.0) * model;
    gl_Position = world * VIEW * PROJECTION;
    vWorldPosition = world.xyz;
}

--Frag
#version 330 core
#include "includes/lighting.fs"
#include "includes/fogOfWar.glsl"

uniform sampler2D depthMap;
uniform vec4 mapRect;
uniform float depthRange = 12.0;
uniform float fineDepthRange = 1.0;
uniform vec3 shallowColor = vec3(0.08, 0.36, 0.44);
uniform vec3 deepColor = vec3(0.02, 0.10, 0.20);
uniform vec3 skyColor = vec3(0.55, 0.70, 0.85);
uniform vec3 foamColor = vec3(0.9, 0.95, 0.95);
uniform float fogScale = 1.0;
uniform float waveScale = 1.0;

in vec3 vWorldPosition;

layout(location = 0) out vec4 finalColor;

#define FOG_LN2 1.44269504

vec2 depthUv(vec2 xz)
{
    return (xz - mapRect.xy) / mapRect.zw;
}

float waterDepth(vec3 p)
{
    vec2 uv = depthUv(p.xz);
    vec2 texel = 0.5 / vec2(textureSize(depthMap, 0));
    vec2 inside = clamp(uv, texel, 1.0 - texel);
    float depth = texture(depthMap, inside).r;
    float outside = length((uv - inside) * mapRect.zw);
    return max(depth, clamp(outside / (depthRange * 4.0), 0.0, 1.0));
}

float fineDepth(vec2 xz)
{
    vec2 uv = depthUv(xz);
    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return fineDepthRange;
    return texture(depthMap, uv).g * fineDepthRange;
}

float shoreDistance(vec2 xz, float meters)
{
    vec2 cell = mapRect.zw / vec2(textureSize(depthMap, 0));
    float gx = (fineDepth(xz + vec2(cell.x, 0.0)) - fineDepth(xz - vec2(cell.x, 0.0))) / (2.0 * cell.x);
    float gz = (fineDepth(xz + vec2(0.0, cell.y)) - fineDepth(xz - vec2(0.0, cell.y))) / (2.0 * cell.y);
    return meters / max(length(vec2(gx, gz)), 0.03);
}

float waveWeight(float frequency, float dist)
{
    return clamp(1.5 - dist * frequency / 160.0, 0.0, 1.0);
}

vec3 waveNormal(vec2 p, float dist)
{
    float t = TIME * waveScale;
    vec2 d = vec2(0.0);
    d += vec2(0.8, 0.6) * cos(dot(p, vec2(0.8, 0.6)) * 0.35 + t * 1.1) * 0.35 * waveWeight(0.35, dist);
    d += vec2(-0.5, 0.86) * cos(dot(p, vec2(-0.5, 0.86)) * 0.62 + t * 1.7) * 0.22 * waveWeight(0.62, dist);
    d += vec2(0.97, -0.24) * cos(dot(p, vec2(0.97, -0.24)) * 1.3 + t * 2.3) * 0.12 * waveWeight(1.3, dist);
    d += vec2(-0.3, -0.95) * cos(dot(p, vec2(-0.3, -0.95)) * 2.6 + t * 3.1) * 0.06 * waveWeight(2.6, dist);
    return normalize(vec3(-d.x * 0.25, 1.0, -d.y * 0.25));
}

void main()
{
    transparencyClip();

    float depth = waterDepth(vWorldPosition);
    vec3 toCamera = CAMERA_POS - vWorldPosition;
    float dist = length(toCamera);
    vec3 V = toCamera / max(dist, 0.0001);
    vec3 N = waveNormal(vWorldPosition.xz, dist);

    vec3 base = mix(shallowColor, deepColor, pow(smoothstep(0.0, 0.5, depth), 0.8));
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.0);

    vec3 lit = base * liftLight(AMBIENT) * 0.55;
    float spec = 0.0;
    for (int i = 0; i < lightsCount.dir; ++i)
    {
        float I = dirLights[i].intensity;
        vec3 L = normalize(-dirLights[i].direction);
        lit += dirLights[i].diffuse * max(dot(N, L), 0.0) * base * I * 0.6;
        spec += pow(max(dot(reflect(-L, N), V), 0.0), 900.0) * I;
    }
    lit = mix(lit, skyColor * liftLight(AMBIENT), fresnel * 0.6);

    float meters = fineDepth(vWorldPosition.xz);
    float shoreDist = meters < fineDepthRange * 0.6 ? shoreDistance(vWorldPosition.xz, meters) : 100.0;
    float surge = 0.5 + 0.5 * sin(TIME * 1.3 + dot(vWorldPosition.xz, vec2(0.11, 0.07)));
    float breakup = 0.7 + 0.3 * sin(vWorldPosition.x * 0.9 + TIME * 0.8) * sin(vWorldPosition.z * 1.1 - TIME * 0.6);
    float foam = (1.0 - smoothstep(0.25, 1.1 + surge * 0.7, shoreDist)) * smoothstep(0.0, 0.02, meters) * breakup;
    lit = mix(lit, foamColor * liftLight(AMBIENT), foam * 0.55);
    lit += vec3(spec) * mix(0.12, 1.2, waveWeight(0.35, dist));

    float alpha = mix(0.28, 1.0, smoothstep(0.01, 0.4, depth));
    alpha = max(alpha, fresnel * 0.9 * smoothstep(0.05, 0.3, depth));
    alpha = max(alpha, foam * 0.8);
    alpha *= smoothstep(0.0, 0.05, meters);
    float fogOfWar = fogOfWarValue(vWorldPosition);
    alpha = mix(1.0, alpha, smoothstep(0.05, 0.42, fogOfWar));

    float d2 = dist * dist;
    float fog = exp2(-FOG_DENSITY * fogScale * fogScale * d2 * FOG_LN2);
    finalColor = fogMix(vec4(lit, alpha), fog, FOG);
    finalColor.rgb = applyFogOfWarValue(finalColor.rgb, fogOfWar);
}
