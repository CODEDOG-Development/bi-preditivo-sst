"""Gera dados FICTÍCIOS para a simulação do BI preditivo de SST.
Mantém só os números das obras e a estrutura de campos do Relatório Estatístico Mensal."""
import json, random, math, datetime, sys

random.seed(2026)
ANO = 2026
OBRAS_HHT = ['MATRIZ', 'CDM', '131', '138.03', '138.04', '139.01', '139.02', '139.03', '141.02', '141.03', '141.04',
             '142.01', '142.02', '142.03', '144', '145.01', '145.02', '148', '149', '150', '151', '152.01', '152.02', '152.03']
MESES_HHT = 11            # jan–nov com HHT; dezembro fica sem HHT de propósito
ULTIMO_DIA_DEZ = 15

def poisson(lam):
    L, k, p = math.exp(-lam), 0, 1.0
    while True:
        p *= random.random()
        if p <= L: return k
        k += 1

# ---------- HHT por obra e mês ----------
hht = []
perfil = {}
for o in OBRAS_HHT:
    if o in ('MATRIZ', 'CDM'):
        ini, fim, pico = 1, 12, random.randint(110, 220)
    else:
        ini = random.choice([1, 1, 1, 2, 3, 4, 6, 8])
        fim = random.choice([12, 12, 12, 9, 10]) if ini < 6 else 12
        pico = random.choice([random.randint(30, 120), random.randint(250, 520), random.randint(500, 900)])
    perfil[o] = (ini, fim, pico)
    for m in range(1, MESES_HHT + 1):
        if m < ini or m > fim: continue
        rampa = min(1.0, 0.35 + 0.22 * (m - ini))
        ef = max(4, int(pico * rampa * random.uniform(0.88, 1.08)))
        h_pessoa = random.uniform(196, 232)
        hht.append({'obra': o, 'ano': ANO, 'mes': m, 'efetivo': ef,
                    'efetivoTerc': int(ef * random.uniform(0.0, 0.25)),
                    'hht': round(ef * h_pessoa, 2), 'thht': round(ef * random.uniform(2, 6), 2)})
# um mês com HHT fora do padrão, para o alerta de qualidade aparecer
alvo = next(h for h in hht if h['obra'] == '149' and h['mes'] >= 8) if any(h['obra'] == '149' and h['mes'] >= 8 for h in hht) else hht[-1]
alvo['hht'] = round(alvo['efetivo'] * 318, 2)

# ---------- listas fictícias ----------
FUNCOES = ['Montador', 'Eletricista montador', 'Ajudante geral', 'Encarregado de montagem', 'Motorista', 'Operador de guindaste',
           'Armador', 'Carpinteiro', 'Pedreiro', 'Topógrafo', 'Soldador', 'Operador de escavadeira', 'Almoxarife', 'Técnico de segurança']
ATIVIDADES = ['Montagem de torre', 'Lançamento de cabos', 'Escavação de fundação', 'Concretagem', 'Armação de ferragens',
              'Transporte de materiais', 'Içamento de cargas', 'Supressão vegetal', 'Montagem eletromecânica', 'Aterramento',
              'Deslocamento entre frentes', 'Manutenção de equipamentos', 'Atividades administrativas']
ETAPAS = ['Mobilização', 'Fundação', 'Montagem', 'Lançamento', 'Obras civis', 'Comissionamento', 'Apoio']
CAUSAS = ['Falta de atenção à tarefa', 'Piso irregular', 'Ferramenta inadequada', 'Falha de comunicação', 'Procedimento não seguido',
          'Condição climática', 'Falha mecânica', 'Animal peçonhento', 'Velocidade incompatível', 'Manuseio incorreto de carga',
          'Sinalização insuficiente', 'Arrumação e limpeza deficientes']
NATUREZAS = ['Queda de mesmo nível', 'Corte', 'Prensamento', 'Torção', 'Batida contra objeto', 'Picada de inseto',
             'Projeção de partículas', 'Colisão de veículo', 'Esforço excessivo', 'Queda de material', 'Contato com superfície quente']
TIPOS_LESAO = ['Corte, laceração, ferida contusa, punctura', 'Contusão, esmagamento (superfície cutânea intacta)', 'Distensão, torção',
               'Escoriação, abrasão (ferimento superficial)', 'Fratura', 'Corpo estranho', 'Queimadura ou escaldadura – efeito de temperatura elevada',
               'Lesão imediata', 'Envenenamento ou intoxicação aguda']
PARTES = ['Dedo/Mão', 'Pé/Tornozelo', 'Perna/Joelho', 'Pulso/Braço/Cotovelo', 'Cabeça/Face', 'Olho', 'Costa', 'Torax', 'Partes Múltiplas']
TEMPOS = ['< 1 mês', '1 a 3 meses', '3 a 6 meses', '6 a 12 meses', '12 a 36 meses', '36 a 72 meses', '72 a 120 meses', '> 120 meses']
GERENCIAS = ['Gerência A', 'Gerência B', 'Gerência C', 'Gerência D', 'Gerência Administrativa']

# classe -> (taxa por milhão de HHT, tipo de ocorrência, classificação Tabocas, dano, PGs possíveis)
CLASSES = [
    (9.0, 'SAF - Lesão Sem Afastamento', 'FAC', 'Lesão', ['PG1', 'PG1', 'PG2', 'PG2', 'PG3']),
    (3.2, 'SAF - Lesão Sem Afastamento', 'MTC', 'Lesão', ['PG1', 'PG2', 'PG2', 'PG3', 'PG4']),
    (2.6, 'SAF - Lesão Sem Afastamento', 'RWC', 'Lesão', ['PG2', 'PG2', 'PG3', 'PG4']),
    (1.2, 'CAF - Lesão Com Afastamento', 'LTI', 'Lesão', ['PG3', 'PG4', 'PG4']),
    (7.5, 'ATR - Acidente de Trânsito', 'TRANSITO', 'Patrimônio - Veículo', ['PG1', 'PG2', 'PG3', 'PG4']),
    (5.5, 'AP - Acidentes com Dano Patrimonial', 'DANOS MATERIAIS', 'Sem Lesão', ['PG1', 'PG2', 'PG2', 'PG3']),
    (2.4, 'QA - Incidentes (Quase Acidente)', 'INCIDENTE', 'Sem Lesão', ['PG2', 'PG3', 'PG4', 'PG4']),
    (2.8, 'SAA - Atendimento Ambulatorial', 'SAA', 'Lesão', ['PG1', 'PG1', 'PG2']),
    (0.5, 'ATJ - Acidente de Trajeto', 'TRAJETO', 'Lesão', ['PG2', 'PG3']),
    (0.4, 'NRT - Não Relacionado ao Trabalho', 'N/A', 'Sem Lesão', ['PG1']),
]
gerencia_obra = {o: GERENCIAS[-1] if o in ('MATRIZ', 'CDM') else random.choice(GERENCIAS[:4]) for o in OBRAS_HHT}

def obra_do_registro(o):
    # as obras 142.0x aparecem como "142" na Base_de_Dados, como na planilha
    return '142' if o.startswith('142.') else o

def registro(data, obra, cls):
    taxa, tipo, ct, dano, pgs = cls
    sev = ct == 'LTI'
    custo = round(random.uniform(400, 28000), 2) if ct in ('TRANSITO', 'DANOS MATERIAIS') else 0
    dias = random.randint(2, 45) if sev else (random.randint(1, 10) if ct == 'TRAJETO' and random.random() < 0.5 else 0)
    meses_atras = (datetime.date(ANO, 12, 15) - data).days / 30
    status = 'Concluído' if meses_atras > 2 else random.choice(['Concluído', 'Em andamento', 'Não iniciado'])
    return {
        'data': data.isoformat(), 'obra': obra_do_registro(obra), 'cod': '', 'colaborador': '',
        'sexo': 'F' if random.random() < 0.08 else 'M', 'comunicado': 'SIM' if random.random() < 0.7 else 'NÃO',
        'idade': str(random.randint(19, 62)),
        'empregador': random.choices(['Tabocas', 'L.E.', 'Terceiro'], [88, 8, 4])[0],
        'gerencia': gerencia_obra.get(obra, GERENCIAS[0]), 'encarregado': '',
        'rwc': 'SIM' if ct == 'RWC' else 'NÃO', 'classCliente': tipo.split(' ')[0], 'classTabocas': ct, 'tipo': tipo,
        'pg': random.choice(pgs), 'dano': random.choice([dano, 'Sem Lesão']) if ct == 'DANOS MATERIAIS' else dano,
        'funcao': random.choice(FUNCOES), 'horas': f"{random.randint(0, 9):02d}:{random.choice([0, 15, 30, 45]):02d}",
        'tempoFuncao': random.choice(TEMPOS), 'diasAfast': dias, 'diasDeb': 0,
        'cidade': 'Escritório central' if obra == 'MATRIZ' else f'Canteiro da obra {obra_do_registro(obra)}',
        'etapa': random.choice(ETAPAS), 'atividade': random.choice(ATIVIDADES), 'causa': random.choice(CAUSAS),
        'natureza': random.choice(NATUREZAS), 'tipoLesao': random.choice(TIPOS_LESAO) if dano == 'Lesão' else '',
        'parteCorpo': random.choice(PARTES) if dano == 'Lesão' else 'Sem Lesão', 'status': status, 'custo': custo,
    }

oc = []
# tendência: primeiro semestre um pouco pior que o segundo, como costuma acontecer quando as ações entram
fator_mes = {m: 1.35 if m <= 4 else (1.0 if m <= 8 else 0.8) for m in range(1, 13)}
for h in hht:
    for cls in CLASSES:
        n = poisson(cls[0] * h['hht'] / 1e6 * fator_mes[h['mes']])
        for _ in range(n):
            dia = random.randint(1, 28)
            oc.append(registro(datetime.date(ANO, h['mes'], dia), h['obra'], cls))
# dezembro: registros até o dia 15, ainda sem HHT lançado
for o in OBRAS_HHT:
    ini, fim, pico = perfil[o]
    if fim < 12: continue
    for cls in CLASSES:
        for _ in range(poisson(cls[0] * pico * 210 / 1e6 * 0.5 * fator_mes[12])):
            oc.append(registro(datetime.date(ANO, 12, random.randint(1, ULTIMO_DIA_DEZ)), o, cls))
# obra 153: começou em dezembro e ainda não tem HHT
for cls in (CLASSES[0], CLASSES[4], CLASSES[5]):
    oc.append(registro(datetime.date(ANO, 12, random.randint(1, ULTIMO_DIA_DEZ)), '153', cls))

oc.sort(key=lambda r: r['data'])
for i, r in enumerate(oc):
    r['cod'] = str(1001 + i)
for r in random.sample(oc, 2): r['cod'] = ''
for r in random.sample(oc, 7): r['pg'] = ''

dados = {
    'fonte': 'Dados FICTÍCIOS gerados para demonstração. Só os números das obras e a estrutura dos campos seguem o Relatório Estatístico Mensal.',
    'listas': {'tipoLesao': TIPOS_LESAO, 'gerencia': GERENCIAS},
    'ocorrencias': oc, 'hht': hht,
}
json.dump(dados, open(sys.argv[1], 'w', encoding='utf-8'), ensure_ascii=False, indent=None, separators=(',', ':'))
caf = sum(1 for r in oc if r['classTabocas'] == 'LTI' and r['empregador'] == 'Tabocas')
H = sum(h['hht'] for h in hht)
print(len(oc), 'ocorrências ·', len(hht), 'linhas de HHT ·', round(H), 'HHT · CAF Tabocas', caf, '· TFCA', round(caf / H * 1e6, 2))
