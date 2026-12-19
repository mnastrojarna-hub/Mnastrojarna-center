-- Dobropis v dokumentech zakázky: vlastní druh dokumentu, aby byl všude popsaný jako „Dobropis"
-- a nespouštěl logiku faktur (ta je navázaná na druh 'faktura').
alter type job_file_kind add value if not exists 'dobropis';

