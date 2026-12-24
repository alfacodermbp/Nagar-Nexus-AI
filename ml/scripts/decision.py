"""Apply an offline scene head at its validation threshold."""

import numpy as np


def decide(x, heads, label, info):
    gamma = info["gamma"]
    basis = np.exp(2 * gamma * (x @ heads[label + "_support"].T - 1)) if gamma else x
    return basis @ heads[label + "_w"] + heads[label + "_b"] >= info["threshold"]
