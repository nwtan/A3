import { geminiGenerate } from '../gemini.js';
import { EthicistAgent } from '../agents/Agent_1_Ethicist.js';
import { EconomistAgent } from '../agents/Agent_2_Economist.js';
import { HumanistAgent } from '../agents/Agent_3_Humanist.js';

const SELECTION_SCHEMA = {
  type: 'OBJECT',
  properties: {
    agent: { type: 'STRING' },
    reasons: { type: 'STRING' }
  },
  required: ['agent']
};

export class RouterOrchestrator {
  constructor() {
    this.name = 'debate_router';
    this.agentByName = {
      ethicist: new EthicistAgent(),
      economist: new EconomistAgent(),
      humanist: new HumanistAgent()
    };
  }

  // Get text response from a specific agent
  async respondWithAgent(agentName, contents, apiKey = null) {
    const agent = this.agentByName[agentName] || this.agentByName.ethicist;
    const res = await agent.respond(contents, apiKey);
    return res?.text || '';
  }

  async orchestrate(contents, apiKey = null) {
    // CRITICAL: This prompt guides the router to pick the correct agent
    const orchestratorPrompt = `You are routing a debate club discussion to the most relevant perspective.
Analyze the user's message and determine which debate lens is most needed:

1) ETHICIST - Choose when the discussion involves:
   - Moral questions, rights, duties, or principles
   - "Should we?" or "Is it right/wrong?" questions
   - Conflicts between values or ethical dilemmas
   - Justice, fairness, or moral consistency

2) ECONOMIST - Choose when the discussion involves:
   - Practical feasibility, costs, or trade-offs
   - Resource allocation or scalability concerns
   - Incentives, markets, or policy implementation
   - "Can we afford this?" or "Will this work?" questions;

3) HUMANIST - Choose when the discussion involves:
   - Personal stories, lived experiences, or human impact
   - Questions about who is affected or harmed
   - Emotional dimensions or human dignity
   - Voices that might be overlooked in abstract debates

Available agents: "ethicist", "economist", "humanist". ONLY USE ONE OF THESE AGENTS.

Instructions:
- Consider the most recent user message with highest weight
- Look for keywords, question types, and underlying concerns
- If multiple perspectives apply, choose the ONE most central to addressing their point
- Default to "ethicist" for general philosophical discussions

Output strictly as JSON:
{
  "agent": "ethicist",
  "reasons": "User is asking about moral obligations and what's right"
}`;

    const result = await geminiGenerate({
      contents,
      systemPrompt: orchestratorPrompt,
      config: { responseMimeType: 'application/json', responseSchema: SELECTION_SCHEMA },
      apiKey
    });

    let agent = 'ethicist';
    let reasons = 'Defaulted to ethicist';

    try {
      const parsed = JSON.parse(result.text);
      const rawAgent = String(parsed?.agent || '').toLowerCase();
      if (rawAgent === 'ethicist') agent = 'ethicist';
      else if (rawAgent === 'economist') agent = 'economist';
      else if (rawAgent === 'humanist') agent = 'humanist';
      if (parsed?.reasons) reasons = String(parsed.reasons);
    } catch (_) {}

    const text = await this.respondWithAgent(agent, contents, apiKey);
    const frameSet = { frames: { persona: { value: agent, rationale: [reasons] } } };

    return { assistantMessage: text || '', frameSet, agent, reasons };
  }
}
