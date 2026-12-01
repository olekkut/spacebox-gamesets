--Vert
#version 330 core
layout (location = 0) in vec3 aPosition;
layout (location = 1) in vec3 aNormal;
layout (location = 2) in vec2 aTexCoord;
uniform mat4 projection;
uniform mat4 view;
uniform mat4 model;
uniform mat4 lightModel;
uniform int useLightModel = 0;
uniform mat4 viewToRender;
uniform int useViewToRender = 0;
out vec3 Normal;
out vec3 LightNormal;
out vec3 LightPos;
out vec3 LightView;
out vec3 FragPos;
out vec2 TexCoords;
out vec3 vPos;
out vec4 screenPos;
out vec3 ViewNormal;
void main()
{
   vec4 wp = vec4(aPosition, 1.0) * model;
   gl_Position = wp * view * projection;
   FragPos = vec3(vec4(aPosition, 1.0) * model);
   Normal = aNormal;
   ViewNormal = aNormal * mat3(model) * mat3(view);
   TexCoords = aTexCoord;
   vPos = wp.xyz;
   screenPos = useLightModel == 1 ? vec4(aPosition, 1.0) * lightModel * view * projection : gl_Position;

   if (useViewToRender == 1)
   {
       vec4 viewPos = wp * view;
       mat3 toRender = mat3(viewToRender);
       LightPos = (viewPos * viewToRender).xyz;
       LightNormal = aNormal * mat3(model) * mat3(view) * toRender;
       LightView = normalize(-viewPos.xyz) * toRender;
   }
   else
   {
       LightPos = wp.xyz;
       LightNormal = aNormal;
       LightView = vec3(0.0);
   }
}

--Frag
#version 330 core
#include "includes/lighting.fs"
#include "includes/gbuffer.glsl"

in vec3 FragPos;
in vec3 Normal;
in vec2 TexCoords;
in vec3 vPos;
in vec4 screenPos;
in vec3 LightNormal;
in vec3 LightPos;
in vec3 LightView;
in vec3 ViewNormal;
uniform int useViewToRender = 0;
uniform float gBufferMask = 1.0;
uniform vec3 viewPos;
uniform vec3 blockLight = vec3(0.0);
uniform float ambientScale = 1.0;
uniform float blockLightStrength = 0.52;
uniform float blockLightSaturation = 0.5;

layout(location = 0) out vec4 gColor;   

uniform sampler2D texture0;
uniform sampler2D texture1;
uniform vec2 alphaRange = vec2(0.1, 2.0);
uniform float pointLightStrength = 0.5;
uniform vec3 flashlightColor = vec3(0.96, 0.87, 0.67);

const vec3 lightDir = vec3(1, 1, 1);
const vec3 lightColor = vec3(1, 1, 1);
const float shadows = 0.2;
const float flashlightRadius = 0.6;
const float flashlightIntensity = 1.7;
const float flashlightFalloff = 0.9;
const vec2 flashlightCenter = vec2(0.0, -0.4);

void main()
{
   vec4 texColor = texture(texture0, TexCoords);
   if(texColor.a < alphaRange.x || texColor.a >= alphaRange.y)
       discard;
   if (transparencyDepthOnly()) return;

   vec3 norm = normalize(Normal);
   vec3 V = normalize((useViewToRender == 1 ? viewPos : CAMERA_POS) - vPos);
   vec3 base = texColor.rgb;
   
   vec3 lightDirection = normalize(lightDir);
   float diff = max(dot(norm, lightDirection), shadows);
   vec3 shading = diff * lightColor;
   
   vec3 ambientLight = shading * clamp(0.3 + AMBIENT * 0.6, 0.5, 1) * ambientScale;
   
   vec3 lightNorm = normalize(LightNormal);
   vec3 lightV = useViewToRender == 1 ? normalize(LightView) : V;
   vec3 pointLight = accumulatePointLightsWithAmbient(lightNorm, lightV, LightPos, base, vec3(0.1)) * pointLightStrength;
   float shadowFactor = smoothstep(shadows, 1.0, diff);
   pointLight *= shadowFactor;

   vec2 ndc = screenPos.xy / screenPos.w;
   float distanceFromCenter = length(ndc - flashlightCenter);
   
   float flashlightFactor = 1.0 - smoothstep(0.0, flashlightRadius, distanceFromCenter);
   flashlightFactor = pow(flashlightFactor, flashlightFalloff);
   flashlightFactor = clamp(flashlightFactor, 0.0, 1.0);

   vec3 stableV = V;
   stableV.x = 0.0;
   stableV.y = 0.0;
   stableV = normalize(stableV);
   
   float surfaceAngle = dot(norm, stableV) * 0.5 + 0.5;
   
   flashlightFactor *= surfaceAngle;
   
   vec3 flashlightContribution = base * flashlightColor * flashlightIntensity * flashlightFactor;
   
   vec3 heldBlockLight = min(blockLight, vec3(1.0));
   float blockLightLuma = dot(heldBlockLight, vec3(0.299, 0.587, 0.114));
   heldBlockLight = mix(vec3(blockLightLuma), heldBlockLight, blockLightSaturation) * blockLightStrength;

   vec3 combined = base * liftLight(ambientLight + heldBlockLight) + pointLight + flashlightContribution;
   vec4 emission = texture(texture1, TexCoords);
   vec3 final = mix(combined, base, emission.a);
   
   gColor = vec4(final, texColor.a);
   if (transparencyAccumulating())
   {
       transparencyAccumulate(gColor, length((useViewToRender == 1 ? viewPos : CAMERA_POS) - vPos), gColor, gNormal);
       return;
   }
   writeGBuffer(ViewNormal, emission.a > 0.5 ? GBUFFER_MASK_NONE : gBufferMask);
}