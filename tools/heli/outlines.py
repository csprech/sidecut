# Outlines of the helicopter seen from the side, (y forward, z up) in metres. model.py cuts windows and doors with them, decals.py draws the panel gaps and the paint with them.
WINDSCREEN = [(3.6, 1.60), (3.0, 1.505), (1.985, 1.30), (1.475, 2.06), (1.475, 2.7), (3.6, 2.7)]
CHIN = [(3.09, 1.0), (2.50, .905), (2.33, .72), (2.62, .60), (3.05, .74)]
FRONTWIN = [(1.835, 1.29), (1.385, 1.965), (1.22, 2.06), (.755, 2.075), (.715, 1.255), (1.76, 1.255)]
REARWIN = [(.49, 1.255), (.455, 2.075), (-.35, 2.065), (-.405, 1.255)]
REARDOOR = [(.62, .60), (.58, 2.165), (-.50, 2.155), (-.545, .60)]
FRONTDOOR = [(1.80, .62), (1.945, .80), (1.945, 1.235), (1.375, 2.09), (1.26, 2.165), (.60, 2.17), (.64, .60)]
ROUND = dict(WINDSCREEN=[.02, .10, .10, .09, .02, .02], CHIN=[.07] * 5, FRONTWIN=[.10, .16, .10, .09, .09, .05], REARWIN=[.10] * 4, REARDOOR=[.07] * 4, FRONTDOOR=[.07] * 7)
