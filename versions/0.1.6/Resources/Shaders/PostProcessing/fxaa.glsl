--Vert

#version 330 core
layout (location = 0) in vec2 aPos;
layout (location = 1) in vec2 aTexCoords;
out vec2 TexCoords;
void main()
{
    TexCoords = aTexCoords;
    gl_Position = vec4(aPos, 0.0, 1.0);
}


--Frag

#version 330 core
in vec2 TexCoords;
out vec4 FragColor;

uniform sampler2D scene;
uniform sampler2D uNormal;
uniform sampler2D uDepth;
uniform float uEdgeThreshold;
uniform float uEdgeThresholdMin;
uniform float uSubpixel;
uniform int uGeometryEdgesOnly;
uniform float uNormalThreshold;
uniform float uDepthThreshold;

const int SEARCH_STEPS = 5;
const float STEP_SIZES[SEARCH_STEPS] = float[](1.0, 1.5, 2.0, 4.0, 12.0);

float luma(vec3 color)
{
    return dot(color, vec3(0.299, 0.587, 0.114));
}

vec2 clampUv(vec2 uv, vec2 texel)
{
    return clamp(uv, texel * 0.5, vec2(1.0) - texel * 0.5);
}

float lumaAt(vec2 uv, vec2 texel)
{
    return luma(textureLod(scene, clampUv(uv, texel), 0.0).rgb);
}

float normalDifference(vec4 a, vec2 uv)
{
    vec4 b = textureLod(uNormal, uv, 0.0);
    return dot(abs(a - b), vec4(1.0));
}

float depthCurvature(float before, float center, float after)
{
    return abs(before + after - 2.0 * center) / max(1.0 - center, 1e-6);
}

bool isGeometryEdge(vec2 uv)
{
    vec2 texel = 1.0 / vec2(textureSize(uNormal, 0));
    vec2 uvN = clampUv(uv + vec2(0.0, texel.y), texel);
    vec2 uvS = clampUv(uv - vec2(0.0, texel.y), texel);
    vec2 uvE = clampUv(uv + vec2(texel.x, 0.0), texel);
    vec2 uvW = clampUv(uv - vec2(texel.x, 0.0), texel);

    vec4 normalM = textureLod(uNormal, uv, 0.0);
    float normalEdge = max(max(normalDifference(normalM, uvN), normalDifference(normalM, uvS)),
                           max(normalDifference(normalM, uvE), normalDifference(normalM, uvW)));
    if (normalEdge > uNormalThreshold) return true;

    float depthM = textureLod(uDepth, uv, 0.0).r;
    float depthCurve = max(depthCurvature(textureLod(uDepth, uvN, 0.0).r, depthM, textureLod(uDepth, uvS, 0.0).r),
                           depthCurvature(textureLod(uDepth, uvW, 0.0).r, depthM, textureLod(uDepth, uvE, 0.0).r));
    return depthCurve > uDepthThreshold;
}

void main()
{
    vec2 texel = 1.0 / vec2(textureSize(scene, 0));
    vec2 uv = TexCoords;
    vec4 center = textureLod(scene, uv, 0.0);

    float lumaM = luma(center.rgb);
    float lumaN = lumaAt(uv + vec2(0.0, texel.y), texel);
    float lumaS = lumaAt(uv - vec2(0.0, texel.y), texel);
    float lumaE = lumaAt(uv + vec2(texel.x, 0.0), texel);
    float lumaW = lumaAt(uv - vec2(texel.x, 0.0), texel);

    float maxLuma = max(lumaM, max(max(lumaN, lumaS), max(lumaE, lumaW)));
    float minLuma = min(lumaM, min(min(lumaN, lumaS), min(lumaE, lumaW)));
    float range = maxLuma - minLuma;
    if (range < max(uEdgeThresholdMin, maxLuma * uEdgeThreshold) || (uGeometryEdgesOnly != 0 && !isGeometryEdge(uv)))
    {
        FragColor = center;
        return;
    }

    float lumaNW = lumaAt(uv + vec2(-texel.x, texel.y), texel);
    float lumaNE = lumaAt(uv + vec2(texel.x, texel.y), texel);
    float lumaSW = lumaAt(uv + vec2(-texel.x, -texel.y), texel);
    float lumaSE = lumaAt(uv + vec2(texel.x, -texel.y), texel);

    float lumaNS = lumaN + lumaS;
    float lumaWE = lumaW + lumaE;
    float lumaNESE = lumaNE + lumaSE;
    float lumaNWNE = lumaNW + lumaNE;
    float lumaNWSW = lumaNW + lumaSW;
    float lumaSWSE = lumaSW + lumaSE;

    float edgeHorz = abs(-2.0 * lumaW + lumaNWSW) + abs(-2.0 * lumaM + lumaNS) * 2.0 + abs(-2.0 * lumaE + lumaNESE);
    float edgeVert = abs(-2.0 * lumaS + lumaSWSE) + abs(-2.0 * lumaM + lumaWE) * 2.0 + abs(-2.0 * lumaN + lumaNWNE);
    bool horzSpan = edgeHorz >= edgeVert;

    float subpixA = (lumaNS + lumaWE) * 2.0 + lumaNWSW + lumaNESE;
    float lengthSign = horzSpan ? texel.y : texel.x;
    if (!horzSpan)
    {
        lumaN = lumaW;
        lumaS = lumaE;
    }

    float gradientN = lumaN - lumaM;
    float gradientS = lumaS - lumaM;
    bool pairN = abs(gradientN) >= abs(gradientS);
    float gradient = max(abs(gradientN), abs(gradientS));
    float lumaNN = pairN ? lumaN + lumaM : lumaS + lumaM;
    if (pairN) lengthSign = -lengthSign;

    float subpixC = clamp(abs(subpixA / 12.0 - lumaM) / range, 0.0, 1.0);

    vec2 posB = uv;
    vec2 offNP = horzSpan ? vec2(texel.x, 0.0) : vec2(0.0, texel.y);
    if (horzSpan) posB.y += lengthSign * 0.5;
    else posB.x += lengthSign * 0.5;

    vec2 posN = posB - offNP * STEP_SIZES[0];
    vec2 posP = posB + offNP * STEP_SIZES[0];
    float halfLumaNN = lumaNN * 0.5;
    float gradientScaled = gradient * 0.25;
    bool lumaMLTZero = lumaM - halfLumaNN < 0.0;

    float lumaEndN = lumaAt(posN, texel) - halfLumaNN;
    float lumaEndP = lumaAt(posP, texel) - halfLumaNN;
    bool doneN = abs(lumaEndN) >= gradientScaled;
    bool doneP = abs(lumaEndP) >= gradientScaled;
    if (!doneN) posN -= offNP * STEP_SIZES[1];
    if (!doneP) posP += offNP * STEP_SIZES[1];

    for (int i = 2; i < SEARCH_STEPS; i++)
    {
        if (doneN && doneP) break;
        if (!doneN) lumaEndN = lumaAt(posN, texel) - halfLumaNN;
        if (!doneP) lumaEndP = lumaAt(posP, texel) - halfLumaNN;
        doneN = abs(lumaEndN) >= gradientScaled;
        doneP = abs(lumaEndP) >= gradientScaled;
        if (!doneN) posN -= offNP * STEP_SIZES[i];
        if (!doneP) posP += offNP * STEP_SIZES[i];
    }

    float dstN = horzSpan ? uv.x - posN.x : uv.y - posN.y;
    float dstP = horzSpan ? posP.x - uv.x : posP.y - uv.y;
    bool directionN = dstN < dstP;
    float dst = min(dstN, dstP);
    bool goodSpan = directionN ? (lumaEndN < 0.0) != lumaMLTZero : (lumaEndP < 0.0) != lumaMLTZero;
    float pixelOffset = goodSpan ? 0.5 - dst / (dstN + dstP) : 0.0;

    float subpixF = (-2.0 * subpixC + 3.0) * subpixC * subpixC;
    float subpixOffset = subpixF * subpixF * uSubpixel;
    float offset = max(pixelOffset, subpixOffset);

    vec2 finalUv = uv;
    if (horzSpan) finalUv.y += offset * lengthSign;
    else finalUv.x += offset * lengthSign;

    FragColor = vec4(textureLod(scene, clampUv(finalUv, texel), 0.0).rgb, center.a);
}
