-- D079: el agente personal acepta textos largos (actas, transcripciones, prompts) de hasta 60 000 caracteres.
alter table public.studio_agent_messages drop constraint if exists studio_agent_messages_content_check;
alter table public.studio_agent_messages add constraint studio_agent_messages_content_check
  check (char_length(content) between 1 and 60000);
