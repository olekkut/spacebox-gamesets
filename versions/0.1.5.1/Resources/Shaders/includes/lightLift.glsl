vec3 liftLight(vec3 light)
{
    if (LIGHT_LIFT < 0.0) return light * (1.0 + LIGHT_LIFT);
    return light + (vec3(1.0) - clamp(light, 0.0, 1.0)) * LIGHT_LIFT;
}
