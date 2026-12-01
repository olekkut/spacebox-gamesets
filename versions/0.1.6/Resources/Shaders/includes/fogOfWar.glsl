layout(std140) uniform FOGOFWAR
{
    vec4 FOW_RECT;
    vec4 FOW_PARAMS;
    vec4 FOW_EXTRA;
};

uniform sampler2D fogOfWarMask;

float fogOfWarValue(vec3 world)
{
    if (FOW_PARAMS.x < 0.5) return 1.0;
    vec2 uv = (world.xz - FOW_RECT.xy) * FOW_RECT.zw;
    vec2 inside = step(vec2(0.0), uv) * step(uv, vec2(1.0));
    return texture(fogOfWarMask, clamp(uv, vec2(0.0), vec2(1.0))).r * inside.x * inside.y;
}

vec3 applyFogOfWarValue(vec3 color, float value)
{
    if (FOW_PARAMS.x < 0.5) return color;
    float explored = smoothstep(0.05, 0.42, value);
    float visible = smoothstep(0.58, 0.95, value);
    float grey = dot(color, vec3(0.299, 0.587, 0.114));
    float lifted = grey > 1e-4 ? pow(grey, FOW_EXTRA.x) / grey : 1.0;
    vec3 remembered = mix(vec3(grey), color, FOW_PARAMS.z) * (FOW_PARAMS.y * lifted);
    vec3 hidden = color * FOW_PARAMS.w;
    return mix(mix(hidden, remembered, explored), color, visible);
}

vec3 applyFogOfWar(vec3 color, vec3 world)
{
    return applyFogOfWarValue(color, fogOfWarValue(world));
}
