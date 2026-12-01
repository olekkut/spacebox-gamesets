--Vert
#version 330 core
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec2 aUv;
layout(location = 2) in vec4 aParams;

uniform vec3 originOffset = vec3(0.0);

out vec2 vUv;
out vec4 vParams;
out vec3 vWorld;

void main()
{
    vec3 world = aPosition + originOffset;
    vec3 toCamera = CAMERA_POS - world;
    float distance = length(toCamera);
    vec3 lifted = world + toCamera / max(distance, 1e-3) * min(distance * 0.0025, 1.5);
    vUv = aUv;
    vParams = aParams;
    vWorld = world;
    gl_Position = vec4(lifted, 1.0) * VIEW * PROJECTION;
}

--Frag
#version 330 core
#include "../includes/fogOfWar.glsl"

in vec2 vUv;
in vec4 vParams;
in vec3 vWorld;

layout(location = 0) out vec4 finalColor;

uniform sampler2D noiseTexture;
uniform vec3 sunDirection = vec3(0.0, 1.0, 0.0);
uniform vec3 sunColor = vec3(1.0);
uniform vec3 ambientColor = vec3(0.5);
uniform float fogScale = 1.0;

#define FOG_LN2 1.44269504

void main()
{
    float kind = floor(vParams.x);
    float seed = fract(vParams.x) * 7.0;
    float start = vParams.y;
    float lifetime = vParams.z;
    float strength = vParams.w;
    float age = TIME - start;
    float fade = (1.0 - smoothstep(lifetime * 0.6, lifetime, age)) * smoothstep(0.0, 0.15, age);
    if (lifetime <= 0.0 || fade <= 0.0) discard;

    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float angle = atan(p.y, p.x);
    vec4 n1 = texture(noiseTexture, vUv * 0.7 + seed * 0.13);
    vec4 n2 = texture(noiseTexture, vec2(angle * 0.16 + seed, seed * 0.31));
    float edge = r + (n2.r - 0.5) * 0.45 + (n1.g - 0.5) * 0.25;
    vec3 color;
    float alpha;
    if (kind > 0.5 && kind < 1.5)
    {
        float hole = smoothstep(0.42, 0.2, edge);
        float rim = smoothstep(0.32, 0.5, edge) * smoothstep(0.78, 0.52, edge);
        float scorch = smoothstep(1.0, 0.35, edge);
        vec2 dir = r > 1e-3 ? p / r : vec2(0.0);
        float facing = dot(vec3(dir.x, 0.0, dir.y), sunDirection);
        float bowl = smoothstep(0.45, 0.0, edge);
        vec3 soil = vec3(0.075, 0.06, 0.045) * (0.7 + 0.6 * n1.r);
        vec3 lit = soil * (ambientColor * 0.9 + sunColor * clamp(0.5 + facing * 0.6 * bowl, 0.15, 1.1));
        vec3 rimColor = vec3(0.19, 0.15, 0.11) * (ambientColor + sunColor * clamp(0.6 - facing * 0.5, 0.2, 1.0));
        color = mix(vec3(0.018, 0.015, 0.012), lit, smoothstep(0.0, 0.9, hole));
        color = mix(color, rimColor, rim * 0.7);
        alpha = max(max(hole * 0.96, rim * 0.6), scorch * 0.75 * (0.55 + 0.45 * n1.b));
    }
    else if (kind > 1.5)
    {
        float burn = smoothstep(1.0, 0.3, edge);
        color = vec3(0.02, 0.018, 0.016) * (0.6 + 0.8 * n1.r);
        alpha = burn * 0.85 * (0.5 + 0.5 * n1.b);
    }
    else
    {
        float scorch = smoothstep(1.0, 0.2, edge);
        float core = smoothstep(0.35, 0.0, edge);
        color = mix(vec3(0.035, 0.03, 0.025), vec3(0.012, 0.01, 0.008), core) * (0.7 + 0.6 * n1.r);
        alpha = scorch * (0.55 + 0.45 * n1.b) * 0.85 + core * 0.1;
    }

    alpha = clamp(alpha * fade * strength, 0.0, 1.0);
    if (alpha < 0.004) discard;
    vec3 d = vWorld - CAMERA_POS;
    float fog = exp2(-FOG_DENSITY * fogScale * fogScale * dot(d, d) * FOG_LN2);
    vec3 premultiplied = mix(FOG * alpha, color * alpha, fog);
    finalColor = vec4(applyFogOfWar(premultiplied, vWorld), alpha);
}
