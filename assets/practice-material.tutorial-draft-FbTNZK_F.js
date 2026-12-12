var e=`{
  "format": "zhezhi-tutorial-draft",
  "version": 2,
  "draft": {
    "id": "8d1d0fd2-1090-4ffd-b83f-802432fec170",
    "title": "04 选中材料面并计算折图",
    "steps": [
      {
        "workspaceId": "diagram",
        "documentRef": "86644c37-28fe-4826-a20f-e464b1ac0894",
        "viewportId": "compare-before",
        "id": "072ff9d2-423b-4213-9968-602eb2fc919b",
        "name": "认识操作前 CP",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "ff9b2a84-f6ba-4826-a2e1-a5eb7576b402",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "cb76e6cf-5e44-4f49-b22b-4388052030e0"
            ],
            "config": {
              "outline": true,
              "color": "#007f82",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.52,
              "priority": 0,
              "padding": 0
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "af762b13-60f5-40e7-af3b-15f45783d2c6",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "cb76e6cf-5e44-4f49-b22b-4388052030e0"
            ],
            "config": {
              "gesture": "click",
              "duration": 3000,
              "hold": 600,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "5c74a839-82f4-4dfe-8f87-0d5fb00af2ab",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "认识操作前 CP",
              "body": "这里是操作前 CP。高亮覆盖一张完整纸面。本例先选中它，再通过真实计算生成当前折图。读完后点「确认并继续」。",
              "layout": "subtitle",
              "side": "right",
              "offset": 10,
              "maxWidth": 530,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "manual"
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "86644c37-28fe-4826-a20f-e464b1ac0894",
        "viewportId": "compare-before",
        "id": "ac12763d-4ec2-454a-aca1-0ea4ab802bef",
        "name": "选中完整纸面",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "362980ca-5feb-4aca-8dc6-d547a4ae1ba8",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "cb76e6cf-5e44-4f49-b22b-4388052030e0"
            ],
            "config": {
              "outline": true,
              "color": "#007f82",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.52,
              "priority": 0,
              "padding": 0
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "ac49fe7f-dfa5-4a1d-bb98-757bf00bd945",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "cb76e6cf-5e44-4f49-b22b-4388052030e0"
            ],
            "config": {
              "gesture": "click",
              "duration": 3000,
              "hold": 600,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "20c4b3d4-3239-4fc1-9ba8-bd866dd9d840",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "选中完整纸面",
              "body": "在高亮纸面内部单击，选中这个物理材料面。选择检测读取实际业务选区，点纸外或直接点「确认并继续」都不能完成这一步。",
              "layout": "subtitle",
              "side": "right",
              "offset": 10,
              "maxWidth": 530,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "9f7e963c-5d44-43c7-a72e-087083693ff1",
            "label": "选择检测",
            "enabled": true,
            "type": "core.selectionCheck",
            "version": 1,
            "targetIds": [
              "cb76e6cf-5e44-4f49-b22b-4388052030e0"
            ],
            "config": {
              "match": "exact",
              "quantity": 0,
              "ordered": false,
              "errorText": "需要在操作前 CP 中选中高亮的材料面"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "a89ad6e6-562e-4b36-b0c7-95bffc206f3d",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "9f7e963c-5d44-43c7-a72e-087083693ff1",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "9f7e963c-5d44-43c7-a72e-087083693ff1"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "86644c37-28fe-4826-a20f-e464b1ac0894",
        "viewportId": "compare-before",
        "id": "a630897e-9ca4-4352-adfc-882b03296c8d",
        "name": "从操作前 CP 计算",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "99961fc1-17a5-49fd-886e-d15d8e0b39e8",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "cb76e6cf-5e44-4f49-b22b-4388052030e0"
            ],
            "config": {
              "outline": true,
              "color": "#007f82",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.52,
              "priority": 0,
              "padding": 0
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "1dcddb92-afbe-460e-831f-679951c125ed",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "cb76e6cf-5e44-4f49-b22b-4388052030e0"
            ],
            "config": {
              "gesture": "click",
              "duration": 3000,
              "hold": 600,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "a473b4aa-fd5b-4419-9b65-ba31bfdab102",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "从操作前 CP 计算",
              "body": "点击本 CP 区域下方的「计算折图」。等待软件完成真实计算后继续；只点击按钮、取消或计算失败都不会算完成。",
              "layout": "subtitle",
              "side": "right",
              "offset": 10,
              "maxWidth": 530,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "59b109c2-bde4-4a30-a019-0ddb250a8aba",
            "label": "折图计算检测",
            "enabled": true,
            "type": "core.solvedCP",
            "version": 1,
            "targetIds": [],
            "config": {
              "phase": "before",
              "errorText": "请从指定 CP 成功计算折图"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "7b0b48c5-112d-4e52-a50c-7fe2c5c2a68f",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "59b109c2-bde4-4a30-a019-0ddb250a8aba",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "59b109c2-bde4-4a30-a019-0ddb250a8aba"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "86644c37-28fe-4826-a20f-e464b1ac0894",
        "viewportId": "compare-before",
        "id": "5cf82c7d-4839-4e02-ac29-c252ebf93c33",
        "name": "确认计算结果",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "a3c7cc36-06f0-4eb3-abeb-0c4ccb71f400",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "cb76e6cf-5e44-4f49-b22b-4388052030e0"
            ],
            "config": {
              "outline": true,
              "color": "#007f82",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.52,
              "priority": 0,
              "padding": 0
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "c1ecc843-e7d8-4f18-9d79-d4a3ac8422f5",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "cb76e6cf-5e44-4f49-b22b-4388052030e0"
            ],
            "config": {
              "gesture": "click",
              "duration": 3000,
              "hold": 600,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "d3800944-c281-4872-9969-15a7e7c87fed",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "确认计算结果",
              "body": "操作前 CP 的计算已成功。以后修改折痕后，可通过同一入口重新计算。点「确认并继续」完成练习。",
              "layout": "subtitle",
              "side": "right",
              "offset": 10,
              "maxWidth": 530,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "manual"
        }
      }
    ],
    "targets": [
      {
        "id": "cb76e6cf-5e44-4f49-b22b-4388052030e0",
        "documentRef": "86644c37-28fe-4826-a20f-e464b1ac0894",
        "businessStepId": "e79640bd-d44e-4d02-b5a6-157f5bdd1b2e",
        "stateId": "810d3519-4e75-4fef-9e9f-2fc7bafa5464",
        "phase": "before",
        "viewportId": "compare-before",
        "workspaceId": "diagram",
        "kind": "material-face",
        "locator": {
          "materialId": "[\\"[\\\\\\"704b4bc7-d56c-416e-a87f-1013ee4fc540\\\\\\",\\\\\\"967aa5d2-de39-4d88-907a-bc5448ec6236\\\\\\",\\\\\\"eea6a920-7033-4e97-8017-5d1280cf16a6\\\\\\",\\\\\\"f3f50472-01fe-4bb7-ae9d-dbef65151463\\\\\\"]\\"]",
          "outerSignature": "0,0;0,100000000;100000000,100000000;100000000,0",
          "holeSignatures": [],
          "sourceIds": [
            "704b4bc7-d56c-416e-a87f-1013ee4fc540",
            "967aa5d2-de39-4d88-907a-bc5448ec6236",
            "eea6a920-7033-4e97-8017-5d1280cf16a6",
            "f3f50472-01fe-4bb7-ae9d-dbef65151463"
          ]
        }
      }
    ],
    "names": {
      "cb76e6cf-5e44-4f49-b22b-4388052030e0": "操作前材料面"
    },
    "workspaceDependencies": []
  },
  "presentation": {
    "version": 1,
    "main": {
      "nodes": {}
    },
    "steps": {}
  }
}`;export{e as default};