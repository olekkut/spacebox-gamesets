--Vert
#version 330 core
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec4 aNormal;
layout(location = 2) in vec4 aColor;
layout(location = 3) in vec4 iColumn0;
layout(location = 4) in vec4 iColumn1;
layout(location = 5) in vec4 iColumn2;
layout(location = 6) in vec4 iColor;

uniform mat4 model;
uniform float fogScale = 1.0;
uniform vec2 lodRange = vec2(0.0, 100000.0);
uniform vec2 fadeRange = vec2(99000.0, 100000.0);
uniform float wind = 0.0;
uniform float time = 0.0;
uniform float vertexAlpha = 0.0;

out vec3 vWorldPosition;
out vec3 vNormal;
out vec3 vColor;
out float vEmission;
out float vAlpha;
out float vFog;
flat out float vFogOfWar;

#include "includes/fogOfWar.glsl"

#define FOG_LN2 1.44269504

float fogFac(vec3 p, float k)
{
    float d2 = dot(p - CAMERA_POS, p - CAMERA_POS);
    return exp2(-FOG_DENSITY * k * k * d2 * FOG_LN2);
}

void main()
{
    vec4 p = vec4(aPosition, 1.0);
    vec3 local = vec3(dot(p, iColumn0), dot(p, iColumn1), dot(p, iColumn2));
    vec3 origin = (vec4(iColumn0.w, iColumn1.w, iColumn2.w, 1.0) * model).xyz;
    vec3 world = (vec4(local, 1.0) * model).xyz;

    float sway = wind * max(aPosition.y, 0.0) * 0.02;
    float phase = time * 1.3 + origin.x * 0.11 + origin.z * 0.07;
    world.xz += vec2(sin(phase), cos(phase * 0.8)) * sway;

    float dist = distance(origin, CAMERA_POS);
    float keep = step(lodRange.x, dist) * (1.0 - step(lodRange.y, dist));
    float fade = 1.0 - smoothstep(fadeRange.x, fadeRange.y, dist);
    world = origin + (world - origin) * (keep * fade);

    vec4 n = vec4(aNormal.xyz, 0.0);
    vNormal = vec3(dot(n, iColumn0), dot(n, iColumn1), dot(n, iColumn2)) * mat3(model);
    vColor = mix(aColor.rgb * mix(vec3(1.0), iColor.rgb, aColor.a), aColor.rgb * iColor.rgb, vertexAlpha);
    vEmission = iColor.a * (1.0 - vertexAlpha);
    vAlpha = mix(1.0, aColor.a * iColor.a, vertexAlpha);
    vWorldPosition = world;
    vFog = fogFac(world, fogScale);
    vFogOfWar = fogOfWarValue(origin);
    gl_Position = vec4(world, 1.0) * VIEW * PROJECTION;
}

--Frag
#version 330 core
#include "includes/lighting.fs"
#include "includes/gbuffer.glsl"
#include "includes/fogOfWar.glsl"

uniform vec4 color = vec4(1.0);
uniform float hemisphere = 0.35;
uniform float specularStrength = 0.03;
uniform float wrap = 0.25;
uniform float opacity = 1.0;
uniform float vertexAlpha = 0.0;

in vec3 vWorldPosition;
in vec3 vNormal;
in vec3 vColor;
in float vEmission;
in float vAlpha;
in float vFog;
flat in float vFogOfWar;

layout(location = 0) out vec4 finalColor;

vec3 sunLight(vec3 N, vec3 V, vec3 base)
{
    vec3 sum = vec3(0.0);
    for (int i = 0; i < lightsCount.dir; ++i)
    {
        float I = dirLights[i].intensity;
        vec3 L = normalize(-dirLights[i].direction);
        float diff = max((dot(N, L) + wrap) / (1.0 + wrap), 0.0);
        float spec = pow(max(dot(N, normalize(L + V)), 0.0), 24.0) * specularStrength;
        sum += (dirLights[i].diffuse * diff * base + dirLights[i].specular * spec * diff) * I;
    }
    return sum;
}

void main()
{
    vec3 p = vWorldPosition;
    vec3 N = normalize(vNormal);
    if (!gl_FrontFacing) N = -N;
    vec3 toCamera = CAMERA_POS - p;
    vec3 V = toCamera / max(length(toCamera), 0.0001);

    vec3 albedo = pow(clamp(vColor, 0.0, 1.0), vec3(2.2)) * color.rgb;
    float sky = mix(1.0 - hemisphere, 1.0, N.y * 0.5 + 0.5);
    vec3 lit = liftLight(AMBIENT) * sky * albedo
             + sunLight(N, V, albedo)
             + accumulatePointLights(N, V, p, albedo)
             + accumulateSpotLights(N, V, p, albedo)
             + albedo * vEmission * 2.0;

    finalColor = fogMix(vec4(lit, opacity * vAlpha), vFog, FOG);
    finalColor.rgb = applyFogOfWarValue(finalColor.rgb, vFogOfWar);
    if (vertexAlpha > 0.5) finalColor = vec4(lit, opacity * vAlpha * clamp(vFog, 0.0, 1.0));
    writeGBuffer(N * mat3(VIEW), GBUFFER_MASK_WORLD);
}
