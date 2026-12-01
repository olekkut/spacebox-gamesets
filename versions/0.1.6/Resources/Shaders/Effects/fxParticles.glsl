--Vert
#version 330 core
layout(location = 0) in vec4 iPosSize;
layout(location = 1) in vec4 iColor;
layout(location = 2) in vec4 iAxis;
layout(location = 3) in vec4 iParams;

uniform vec3 camRight;
uniform vec3 camUp;

out vec2 vCorner;
out vec2 vRotation;
out vec4 vColor;
out vec4 vParams;
out vec3 vWorld;
out float vSize;

void main()
{
    vec2 corner = vec2((gl_VertexID & 1) == 0 ? -1.0 : 1.0, (gl_VertexID & 2) == 0 ? -1.0 : 1.0);
    vec3 center = iPosSize.xyz;
    float size = iPosSize.w;
    int shape = int(iParams.x + 0.5);
    vec3 world;
    vec2 rotation = vec2(1.0, 0.0);
    if (shape == 2)
    {
        vec3 tail = iAxis.xyz;
        float tailLength = length(tail);
        vec3 along = tailLength > 1e-5 ? tail / tailLength : camUp;
        vec3 mid = center + tail * 0.5;
        vec3 toEye = normalize(CAMERA_POS - mid);
        vec3 side = cross(along, toEye);
        float sideLength = length(side);
        side = sideLength > 1e-5 ? side / sideLength : camRight;
        vec3 head = center - along * size;
        vec3 end = center + tail + along * size;
        world = mix(head, end, corner.x * 0.5 + 0.5) + side * size * corner.y;
    }
    else
    {
        rotation = iAxis.xy;
        vec2 c = vec2(corner.x * rotation.x - corner.y * rotation.y, corner.x * rotation.y + corner.y * rotation.x);
        world = center + (camRight * c.x + camUp * c.y) * size;
    }

    vCorner = corner;
    vRotation = rotation;
    vColor = iColor;
    vParams = iParams;
    vWorld = world;
    vSize = size;
    gl_Position = vec4(world, 1.0) * VIEW * PROJECTION;
}

--Frag
#version 330 core
#include "../includes/fogOfWar.glsl"

in vec2 vCorner;
in vec2 vRotation;
in vec4 vColor;
in vec4 vParams;
in vec3 vWorld;
in float vSize;

layout(location = 0) out vec4 finalColor;

uniform sampler2D sceneDepth;
uniform sampler2D noiseTexture;
uniform int hasDepth = 0;
uniform vec2 nearFar = vec2(1.0, 7000.0);
uniform vec3 camRight;
uniform vec3 camUp;
uniform vec3 sunDirection = vec3(0.0, 1.0, 0.0);
uniform vec3 sunColor = vec3(1.0);
uniform vec3 ambientColor = vec3(0.5);
uniform float fogScale = 1.0;
uniform float smokeOpacity = 1.0;

#define FOG_LN2 1.44269504

float linearDepth(float d)
{
    float z = d * 2.0 - 1.0;
    return 2.0 * nearFar.x * nearFar.y / (nearFar.y + nearFar.x - z * (nearFar.y - nearFar.x));
}

float softness(float range)
{
    if (hasDepth == 0) return 1.0;
    vec2 screen = gl_FragCoord.xy / vec2(textureSize(sceneDepth, 0));
    float scene = linearDepth(texture(sceneDepth, screen).r);
    float self = linearDepth(gl_FragCoord.z);
    return clamp((scene - self) / max(range, 0.05), 0.0, 1.0);
}

vec4 finish(vec3 color, float alpha)
{
    vec3 d = vWorld - CAMERA_POS;
    float fog = exp2(-FOG_DENSITY * fogScale * fogScale * dot(d, d) * FOG_LN2);
    color = mix(FOG * alpha, color, fog);
    color = applyFogOfWar(color, vWorld);
    return vec4(color, alpha);
}

void main()
{
    int shape = int(vParams.x + 0.5);
    float seed = vParams.y;
    float age = vParams.z;
    float heat = vParams.w;
    vec2 p = vCorner;
    float r = length(p);
    vec2 uv = p * 0.5 + 0.5;

    if (shape == 0)
    {
        float a = exp(-r * r * 4.5);
        if (a < 0.004) discard;
        finalColor = finish(vColor.rgb * a * softness(vSize * 0.5), 0.0);
        return;
    }

    if (shape == 5)
    {
        float angle = atan(p.y, p.x) + seed * 6.2831;
        float rays = pow(abs(cos(angle * 2.5)), 18.0) * exp(-r * 2.2) * 0.9;
        float core = exp(-r * r * 9.0);
        float n = texture(noiseTexture, vec2(angle * 0.16, seed + age)).r;
        float a = core + rays * (0.6 + 0.8 * n);
        if (a < 0.004) discard;
        finalColor = finish(vColor.rgb * a, 0.0);
        return;
    }

    if (shape == 2)
    {
        float a = smoothstep(1.0, 0.0, abs(p.y)) * smoothstep(1.0, 0.6, abs(p.x));
        float hot = exp(-p.y * p.y * 6.0);
        a *= mix(0.55, 1.0, hot);
        if (a < 0.004) discard;
        finalColor = finish(vColor.rgb * a, 0.0);
        return;
    }

    if (shape == 4)
    {
        float angle = atan(p.y, p.x);
        float edge = 0.62 + (texture(noiseTexture, vec2(angle * 0.16 + seed, seed * 0.7)).g - 0.5) * 0.7;
        float mask = 1.0 - smoothstep(edge - 0.1, edge, r);
        float alpha = mask * vColor.a;
        if (alpha < 0.01) discard;
        float n = texture(noiseTexture, uv * 0.5 + seed).r;
        vec3 color = vColor.rgb * (0.5 + 0.9 * n) * (ambientColor * 0.9 + sunColor * 0.45 * clamp(0.6 + p.y * 0.5, 0.0, 1.0));
        finalColor = finish(color * alpha, alpha);
        return;
    }

    if (shape == 3)
    {
        vec4 n1 = texture(noiseTexture, uv * 0.6 + vec2(seed, seed * 0.37) + vec2(0.0, -age * 0.35));
        vec4 n2 = texture(noiseTexture, uv * 1.4 - vec2(seed * 0.21, age * 0.25));
        float n = n1.r * 0.65 + n2.g * 0.35;
        float body = smoothstep(1.0, 0.35, r + (n - 0.5) * 1.25);
        float erosion = smoothstep(age * 0.9 - 0.05, age * 0.9 + 0.3, n * body + 0.18);
        float density = body * erosion;
        float temp = clamp((1.0 - r * 1.1) * (1.15 - age * 1.5) + (n - 0.5) * 1.3, 0.0, 1.0);
        vec3 fire = mix(vec3(0.45, 0.06, 0.01), vec3(3.4, 1.15, 0.22), smoothstep(0.1, 0.5, temp));
        fire = mix(fire, vec3(8.0, 4.8, 1.9), smoothstep(0.7, 1.0, temp));
        fire *= max(heat, 0.2);
        vec3 soot = vec3(0.04, 0.035, 0.03) * (ambientColor + sunColor * 0.4);
        vec3 color = mix(soot, fire, smoothstep(0.05, 0.3, temp));
        float alpha = density * vColor.a * softness(vSize * 0.6);
        if (alpha < 0.004) discard;
        finalColor = finish(color * alpha, alpha * (1.0 - smoothstep(0.25, 0.8, temp) * 0.8));
        return;
    }

    vec4 n1 = texture(noiseTexture, uv * 0.55 + vec2(seed * 0.37, seed * 0.71) + vec2(age * 0.04, age * 0.09));
    vec4 n2 = texture(noiseTexture, uv * 1.35 - vec2(seed * 0.53, age * 0.05));
    float n = n1.r * 0.68 + n2.g * 0.32;
    float density = smoothstep(1.0, 0.22, r + (n - 0.5) * 0.95);
    density *= smoothstep(age * 0.55 - 0.1, age * 0.55 + 0.3, n2.g * 0.6 + n1.r * 0.5);
    float camDistance = distance(vWorld, CAMERA_POS);
    float camFade = smoothstep(4.0, 30.0, camDistance);
    float coverage = vSize / max(camDistance, 1.0);
    float closeThin = mix(0.55, 1.0, smoothstep(40.0, 180.0, camDistance)) * (1.0 - 0.35 * smoothstep(0.06, 0.3, coverage));
    float alpha = density * clamp(vColor.a, 0.0, 1.0) * camFade * closeThin * smokeOpacity * softness(vSize * 0.7);
    if (alpha < 0.003) discard;
    vec2 sp = vec2(p.x * vRotation.x - p.y * vRotation.y, p.x * vRotation.y + p.y * vRotation.x);
    vec3 toEye = normalize(CAMERA_POS - vWorld);
    vec3 normal = normalize(camRight * sp.x + camUp * sp.y + toEye * sqrt(max(0.08, 1.0 - r * r)));
    float diffuse = clamp(dot(normal, sunDirection) * 0.6 + 0.4, 0.0, 1.0);
    float shade = mix(0.42, 1.15, n) * mix(0.65, 1.05, n2.b);
    float sky = 0.6 + 0.4 * clamp(normal.y, 0.0, 1.0);
    vec3 lit = vColor.rgb * (ambientColor * sky * 0.7 + sunColor * pow(diffuse, 1.5) * 1.1) * shade;
    float glow = heat * pow(max(1.0 - age * 1.6, 0.0), 2.5) * smoothstep(1.0, 0.0, r);
    lit += vec3(3.2, 1.2, 0.32) * glow * (0.6 + 0.6 * n);
    finalColor = finish(lit * alpha, alpha);
}
